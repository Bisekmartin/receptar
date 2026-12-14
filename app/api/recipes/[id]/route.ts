import { isAdmin } from '@/lib/auth'
import {
  deleteRecipe,
  getRecipe,
  recipeInputSchema,
  recipePatchSchema,
  toPublic,
  updateRecipe,
  validationMessage,
} from '@/lib/recipes'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: Promise<{ id: string }> }

async function parseId(params: Promise<{ id: string }>) {
  const { id } = await params
  const n = parseInt(id)
  return isNaN(n) ? null : n
}

const unauthorized = () => NextResponse.json({ error: 'Neautorizováno' }, { status: 401 })
const invalidId = () => NextResponse.json({ error: 'Neplatné ID' }, { status: 400 })
const notFound = () => NextResponse.json({ error: 'Nenalezeno' }, { status: 404 })

export async function GET(_req: NextRequest, { params }: Params) {
  const id = await parseId(params)
  if (!id) return invalidId()

  const [recipe, admin] = await Promise.all([getRecipe(id), isAdmin()])
  if (!recipe) return notFound()
  return NextResponse.json(admin ? recipe : toPublic(recipe))
}

// PUT = úplná náhrada receptu (formulář)
export async function PUT(req: NextRequest, { params }: Params) {
  if (!await isAdmin()) return unauthorized()

  const id = await parseId(params)
  if (!id) return invalidId()

  const parsed = recipeInputSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: validationMessage(parsed.error) }, { status: 400 })
  }

  const recipe = await updateRecipe(id, parsed.data)
  if (!recipe) return notFound()
  return NextResponse.json(recipe)
}

// PATCH = částečná úprava (např. přepnutí oblíbeného)
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!await isAdmin()) return unauthorized()

  const id = await parseId(params)
  if (!id) return invalidId()

  const parsed = recipePatchSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: validationMessage(parsed.error) }, { status: 400 })
  }

  const recipe = await updateRecipe(id, parsed.data)
  if (!recipe) return notFound()
  return NextResponse.json(recipe)
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!await isAdmin()) return unauthorized()

  const id = await parseId(params)
  if (!id) return invalidId()

  const deleted = await deleteRecipe(id)
  if (!deleted) return notFound()
  return NextResponse.json({ ok: true })
}
