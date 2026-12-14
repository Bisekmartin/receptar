import { isAdmin } from '@/lib/auth'
import { CATEGORIES, createRecipe, recipeInputSchema, searchRecipes, toPublic, validationMessage, type Category } from '@/lib/recipes'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl
  const categoryParam = searchParams.get('category')
  const category = CATEGORIES.find((c) => c === categoryParam) as Category | undefined

  const [recipes, admin] = await Promise.all([
    searchRecipes({
      q: searchParams.get('q') ?? undefined,
      category,
      favorite: searchParams.get('favorite') === '1',
      tag: searchParams.get('tag') ?? undefined,
    }),
    isAdmin(),
  ])
  return NextResponse.json(admin ? recipes : recipes.map(toPublic))
}

export async function POST(req: NextRequest) {
  if (!await isAdmin()) return NextResponse.json({ error: 'Neautorizováno' }, { status: 401 })

  const parsed = recipeInputSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: validationMessage(parsed.error) }, { status: 400 })
  }

  const recipe = await createRecipe(parsed.data)
  return NextResponse.json(recipe, { status: 201 })
}
