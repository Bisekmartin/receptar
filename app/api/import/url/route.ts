import { importFromUrl } from '@/lib/import/url'
import { isAdmin } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  if (!await isAdmin()) return NextResponse.json({ error: 'Neautorizováno' }, { status: 401 })

  const { url } = await req.json()
  if (!url) return NextResponse.json({ error: 'URL je povinná' }, { status: 400 })

  try {
    const result = await importFromUrl(url)
    return NextResponse.json(result)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Nepodařilo se načíst stránku'
    return NextResponse.json({ error: msg }, { status: 422 })
  }
}
