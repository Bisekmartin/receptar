import { Prisma, type Recipe } from '@prisma/client'
import { z } from 'zod'
import { prisma } from './db'

// Sdílená logika receptů pro REST API, stránky i MCP server.

export const CATEGORIES = ['vareni', 'peceni'] as const
export type Category = (typeof CATEGORIES)[number]

const tagsSchema = z
  .array(z.string().trim().toLowerCase().min(1).max(40))
  .max(20, 'Nejvýše 20 štítků')
  .transform((tags) => [...new Set(tags)])

export const recipeInputSchema = z.object({
  title: z.string().trim().min(1, 'Název je povinný').max(200),
  ingredients: z.string().trim().max(20_000).default(''),
  instructions: z.string().trim().max(50_000).default(''),
  category: z.enum(CATEGORIES).default('vareni'),
  favorite: z.boolean().default(false),
  servings: z.number().int().min(1).max(100).nullable().default(null),
  tags: tagsSchema.default([]),
  source: z
    .string()
    .trim()
    .max(2_000)
    .nullable()
    .default(null)
    .transform((s) => (s ? s : null)),
})

export const recipePatchSchema = z
  .object({
    title: z.string().trim().min(1, 'Název je povinný').max(200),
    ingredients: z.string().trim().max(20_000),
    instructions: z.string().trim().max(50_000),
    category: z.enum(CATEGORIES),
    favorite: z.boolean(),
    servings: z.number().int().min(1).max(100).nullable(),
    tags: tagsSchema,
    source: z
      .string()
      .trim()
      .max(2_000)
      .nullable()
      .transform((s) => (s ? s : null)),
  })
  .partial()
  .strict()

export type RecipeInput = z.input<typeof recipeInputSchema>
export type RecipePatch = z.input<typeof recipePatchSchema>

/** Recept bez polí, která smí vidět jen admin. */
export type PublicRecipe = Omit<Recipe, 'source'>

export function toPublic(recipe: Recipe): PublicRecipe {
  const { source: _source, ...rest } = recipe
  return rest
}

/** Převede chybu validace na čitelnou českou zprávu. */
export function validationMessage(error: z.ZodError): string {
  return error.issues
    .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
    .join('; ')
}

export interface SearchOptions {
  q?: string
  category?: Category
  favorite?: boolean
  tag?: string
  limit?: number
}

export async function searchRecipes({ q, category, favorite, tag, limit }: SearchOptions = {}): Promise<Recipe[]> {
  const where: Prisma.RecipeWhereInput = {}
  if (category) where.category = category
  if (favorite) where.favorite = true
  if (tag) where.tags = { has: tag.trim().toLowerCase() }

  const query = q?.trim()
  if (query) {
    where.OR = [
      { title: { contains: query, mode: 'insensitive' } },
      { ingredients: { contains: query, mode: 'insensitive' } },
      { instructions: { contains: query, mode: 'insensitive' } },
      { tags: { has: query.toLowerCase() } },
    ]
  }

  return prisma.recipe.findMany({
    where,
    orderBy: [{ favorite: 'desc' }, { updatedAt: 'desc' }],
    take: limit,
  })
}

export async function getRecipe(id: number): Promise<Recipe | null> {
  return prisma.recipe.findUnique({ where: { id } })
}

export async function createRecipe(input: RecipeInput): Promise<Recipe> {
  const data = recipeInputSchema.parse(input)
  return prisma.recipe.create({ data })
}

/** Vrátí null, pokud recept neexistuje. */
export async function updateRecipe(id: number, patch: RecipePatch): Promise<Recipe | null> {
  const data = recipePatchSchema.parse(patch)
  if (!(await exists(id))) return null
  try {
    return await prisma.recipe.update({ where: { id }, data })
  } catch (err) {
    if (isNotFound(err)) return null
    throw err
  }
}

/** Vrátí smazaný recept, nebo null, pokud neexistuje. */
export async function deleteRecipe(id: number): Promise<Recipe | null> {
  if (!(await exists(id))) return null
  try {
    return await prisma.recipe.delete({ where: { id } })
  } catch (err) {
    if (isNotFound(err)) return null
    throw err
  }
}

export async function listTags(): Promise<string[]> {
  const rows = await prisma.recipe.findMany({ select: { tags: true } })
  return [...new Set(rows.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'cs'))
}

// Předběžná kontrola, aby Prisma nelogovala chybu P2025 u běžného „neexistuje“.
async function exists(id: number): Promise<boolean> {
  return (await prisma.recipe.count({ where: { id } })) > 0
}

function isNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025'
}
