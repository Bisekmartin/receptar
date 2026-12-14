// Bez serverových importů — používá se v klientských i serverových komponentách.

export function parseTagList(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}

export interface RecipeFormData {
  title: string
  ingredients: string
  instructions: string
  category: string
  favorite: boolean
  servings: string
  tags: string
  source: string
}

/** Převede recept (nebo výsledek importu) na hodnoty formuláře. */
export function toFormData(recipe: {
  title?: string
  ingredients?: string
  instructions?: string
  category?: string
  favorite?: boolean
  servings?: number | null
  tags?: string[]
  source?: string | null
}): Partial<RecipeFormData> {
  return {
    title: recipe.title,
    ingredients: recipe.ingredients,
    instructions: recipe.instructions,
    category: recipe.category,
    favorite: recipe.favorite,
    servings: recipe.servings ? String(recipe.servings) : '',
    tags: (recipe.tags ?? []).join(', '),
    source: recipe.source ?? '',
  }
}
