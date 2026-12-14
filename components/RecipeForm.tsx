'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { parseTagList, type RecipeFormData } from '@/lib/recipe-form'

interface Props {
  initial?: Partial<RecipeFormData>
  recipeId?: number
  onCancel?: () => void
}

const EMPTY: RecipeFormData = {
  title: '',
  ingredients: '',
  instructions: '',
  category: 'vareni',
  favorite: false,
  servings: '',
  tags: '',
  source: '',
}

export default function RecipeForm({ initial = {}, recipeId, onCancel }: Props) {
  const router = useRouter()
  const [form, setForm] = useState<RecipeFormData>({ ...EMPTY, ...initial })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const isEdit = !!recipeId

  function set(field: keyof RecipeFormData, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) {
      setError('Zadejte prosím název receptu.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const url = isEdit ? `/api/recipes/${recipeId}` : '/api/recipes'
      const method = isEdit ? 'PUT' : 'POST'
      const servings = parseInt(form.servings, 10)
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          ingredients: form.ingredients,
          instructions: form.instructions,
          category: form.category,
          favorite: form.favorite,
          servings: Number.isInteger(servings) ? servings : null,
          tags: parseTagList(form.tags),
          source: form.source.trim() || null,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error ?? 'Nepodařilo se uložit recept.')
      }
      const data = await res.json()
      router.push(`/recipes/${data.id}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nepodařilo se uložit recept.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">Název receptu</label>
        <input
          type="text"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder="Např. Svíčková na smetaně"
          className="input-field"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">Kategorie</label>
        <div className="flex gap-3">
          {[
            { value: 'vareni', label: 'Vaření' },
            { value: 'peceni', label: 'Pečení' },
          ].map(({ value, label }) => (
            <label key={value} className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="category"
                value={value}
                checked={form.category === value}
                onChange={() => set('category', value)}
                className="accent-gold"
              />
              <span className="text-sm text-stone-700 dark:text-stone-300">{label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[8rem_1fr] gap-4">
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">Porce</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            value={form.servings}
            onChange={(e) => set('servings', e.target.value)}
            placeholder="4"
            className="input-field"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">
            Štítky
            <span className="text-stone-400 dark:text-stone-500 font-normal ml-1">(oddělené čárkou)</span>
          </label>
          <input
            type="text"
            value={form.tags}
            onChange={(e) => set('tags', e.target.value)}
            placeholder="italská, rychlé, vegetariánské"
            className="input-field"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">
          Suroviny
          <span className="text-stone-400 dark:text-stone-500 font-normal ml-1">(každá surovina na nový řádek)</span>
        </label>
        <textarea
          value={form.ingredients}
          onChange={(e) => set('ingredients', e.target.value)}
          placeholder={'200 g mouky\n3 vejce\n100 ml mléka'}
          className="input-field min-h-[140px] resize-y font-mono text-sm"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">Postup</label>
        <textarea
          value={form.instructions}
          onChange={(e) => set('instructions', e.target.value)}
          placeholder="Popište jednotlivé kroky přípravy…"
          className="input-field min-h-[220px] resize-y"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1.5">
          Zdroj
          <span className="text-stone-400 dark:text-stone-500 font-normal ml-1">(URL nebo poznámka, vidíte jen vy)</span>
        </label>
        <input
          type="text"
          value={form.source}
          onChange={(e) => set('source', e.target.value)}
          placeholder="https://… nebo „od babičky“"
          className="input-field"
        />
      </div>

      <div>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={form.favorite}
            onChange={(e) => set('favorite', e.target.checked)}
            className="w-4 h-4 accent-gold"
          />
          <span className="text-sm text-stone-700 dark:text-stone-300">Označit jako oblíbený</span>
        </label>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? 'Ukládám…' : isEdit ? 'Uložit změny' : 'Vytvořit recept'}
        </button>
        <button
          type="button"
          onClick={onCancel ?? (() => router.back())}
          className="btn-secondary"
        >
          Zrušit
        </button>
      </div>
    </form>
  )
}
