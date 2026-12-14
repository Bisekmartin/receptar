import { createHash, timingSafeEqual } from 'node:crypto'
import type { AuthInfo } from '@modelcontextprotocol/server'
import { createMcpHandler, withMcpAuth } from 'mcp-handler'
import { z } from 'zod'
import { importFromUrl } from '@/lib/import/url'
import { clientIp, isLimited, rateLimit } from '@/lib/rate-limit'
import {
  CATEGORIES,
  createRecipe,
  deleteRecipe,
  getRecipe,
  listTags,
  recipeInputSchema,
  recipePatchSchema,
  searchRecipes,
  updateRecipe,
} from '@/lib/recipes'
import type { Recipe } from '@prisma/client'

// MCP server receptáře pro Claude (vlastní konektor).
// Přístup: hlavička `Authorization: Bearer <MCP_TOKEN>`. Token má práva admina.

export const dynamic = 'force-dynamic'

const INSTRUCTIONS = `Toto je osobní receptář uživatele (recepty jsou česky).
- Když se uživatel ptá, jak něco uvařit nebo upéct, nejdřív zavolej search_recipes. Pokud recept v receptáři je, řekni to a použij ho; jinak poraď nový a nabídni jeho uložení.
- Když uživatel řekne „ulož / dej do receptáře“, zavolej create_recipe: suroviny po jedné na řádek, kroky postupu oddělené prázdným řádkem, kategorie "vareni" nebo "peceni".
- Před mazáním nebo přepsáním receptu si ověř ID přes search_recipes nebo get_recipe.`

function json(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] }
}

function error(message: string) {
  return { content: [{ type: 'text' as const, text: message }], isError: true }
}

function summary(r: Recipe) {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    favorite: r.favorite,
    servings: r.servings,
    tags: r.tags,
  }
}

const idSchema = z.number().int().positive().describe('ID receptu')

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      'search_recipes',
      {
        title: 'Hledat recepty',
        description:
          'Prohledá receptář (název, suroviny, postup, štítky; bez ohledu na velikost písmen). Bez dotazu vrátí všechny recepty. Vrací přehled; celý recept načti přes get_recipe.',
        inputSchema: z.object({
          query: z.string().max(200).optional().describe('Hledaný text, např. "boloňská" nebo "kuře"'),
          category: z.enum(CATEGORIES).optional().describe('vareni = vaření, peceni = pečení'),
          tag: z.string().max(40).optional().describe('Jen recepty s tímto štítkem'),
          favorite_only: z.boolean().optional().describe('Jen oblíbené'),
          limit: z.number().int().min(1).max(100).optional().describe('Max. počet výsledků (výchozí 30)'),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ query, category, tag, favorite_only, limit }) => {
        const recipes = await searchRecipes({ q: query, category, tag, favorite: favorite_only, limit: limit ?? 30 })
        return json({ count: recipes.length, recipes: recipes.map(summary) })
      },
    )

    server.registerTool(
      'get_recipe',
      {
        title: 'Zobrazit recept',
        description: 'Vrátí celý recept včetně surovin, postupu, porcí, štítků a zdroje.',
        inputSchema: z.object({ id: idSchema }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ id }) => {
        const recipe = await getRecipe(id)
        return recipe ? json(recipe) : error(`Recept s ID ${id} neexistuje.`)
      },
    )

    server.registerTool(
      'list_tags',
      {
        title: 'Seznam štítků',
        description: 'Vrátí všechny štítky použité v receptáři. Hodí se před přidáním štítků k novému receptu, aby se nevytvářely duplicity.',
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async () => json(await listTags()),
    )

    server.registerTool(
      'create_recipe',
      {
        title: 'Uložit nový recept',
        description:
          'Uloží nový recept do receptáře. Suroviny piš po jedné na řádek, kroky postupu odděluj prázdným řádkem. Štítky malými písmeny (např. "italská", "rychlé").',
        inputSchema: recipeInputSchema,
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      async (input) => {
        const recipe = await createRecipe(input)
        return json({ saved: true, recipe })
      },
    )

    server.registerTool(
      'update_recipe',
      {
        title: 'Upravit recept',
        description: 'Změní vybraná pole existujícího receptu. Pole, která neuvedeš, zůstanou beze změny.',
        inputSchema: z.object({ id: idSchema, changes: recipePatchSchema }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      async ({ id, changes }) => {
        const recipe = await updateRecipe(id, changes)
        return recipe ? json({ updated: true, recipe }) : error(`Recept s ID ${id} neexistuje.`)
      },
    )

    server.registerTool(
      'set_favorite',
      {
        title: 'Nastavit oblíbený',
        description: 'Označí recept jako oblíbený, nebo ho z oblíbených odebere.',
        inputSchema: z.object({ id: idSchema, favorite: z.boolean() }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      async ({ id, favorite }) => {
        const recipe = await updateRecipe(id, { favorite })
        return recipe ? json(summary(recipe)) : error(`Recept s ID ${id} neexistuje.`)
      },
    )

    server.registerTool(
      'delete_recipe',
      {
        title: 'Smazat recept',
        description: 'Trvale smaže recept podle ID. Nevratné — nejdřív ověř ID a název přes search_recipes / get_recipe.',
        inputSchema: z.object({ id: idSchema }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      async ({ id }) => {
        const deleted = await deleteRecipe(id)
        return deleted
          ? json({ deleted: true, id: deleted.id, title: deleted.title })
          : error(`Recept s ID ${id} neexistuje.`)
      },
    )

    server.registerTool(
      'import_recipe_from_url',
      {
        title: 'Načíst recept z webu',
        description:
          'Stáhne recept z webové stránky (schema.org, jinak odhad z HTML) a vrátí ho k doplnění. NEUKLÁDÁ — výsledek zkontroluj a ulož přes create_recipe.',
        inputSchema: z.object({ url: z.url({ protocol: /^https?$/ }).describe('Adresa stránky s receptem') }),
        annotations: { readOnlyHint: true, openWorldHint: true },
      },
      async ({ url }) => {
        try {
          return json(await importFromUrl(url))
        } catch (err) {
          return error(`Načtení se nezdařilo: ${err instanceof Error ? err.message : 'neznámá chyba'}`)
        }
      },
    )
  },
  {
    serverInfo: { name: 'receptar', version: process.env.NEXT_PUBLIC_APP_VERSION ?? '0.0.0' },
    instructions: INSTRUCTIONS,
  },
)

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

async function verifyToken(req: Request, bearerToken?: string): Promise<AuthInfo | undefined> {
  const expected = process.env.MCP_TOKEN
  if (!expected || expected.length < 32 || !bearerToken) return undefined

  // Omezení hádání tokenu: neúspěšné pokusy počítáme na IP.
  if (!timingSafeEqual(digest(bearerToken), digest(expected))) {
    rateLimit(authFailKey(req), AUTH_FAIL_LIMIT, AUTH_FAIL_WINDOW_MS)
    return undefined
  }
  return { token: bearerToken, clientId: 'receptar-admin', scopes: ['recipes'] }
}

const authHandler = withMcpAuth(handler, verifyToken, { required: true })

const AUTH_FAIL_LIMIT = 10
const AUTH_FAIL_WINDOW_MS = 15 * 60_000
const authFailKey = (req: Request) => `mcp-auth-fail:${clientIp(req)}`

async function guarded(req: Request): Promise<Response> {
  if (isLimited(authFailKey(req), AUTH_FAIL_LIMIT) || !rateLimit(`mcp:${clientIp(req)}`, 120, 60_000)) {
    return Response.json({ error: 'Příliš mnoho požadavků' }, { status: 429 })
  }
  return authHandler(req)
}

export { guarded as GET, guarded as POST, guarded as DELETE }
