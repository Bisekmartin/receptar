import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

// Stahování cizích URL bez možnosti sáhnout do interní sítě (ochrana proti SSRF).
// Ověřuje se každý krok přesměrování. Zbytkové riziko: DNS rebinding mezi
// ověřením a samotným spojením — pro jednouživatelskou aplikaci akceptováno.

const MAX_REDIRECTS = 5
const MAX_BYTES = 5 * 1024 * 1024

export async function safeFetchText(rawUrl: string, timeoutMs = 10_000): Promise<string> {
  let url = parseHttpUrl(rawUrl)
  const signal = AbortSignal.timeout(timeoutMs)

  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    await assertPublicHost(url.hostname)

    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecipeCatalog/1.0)' },
      redirect: 'manual',
      signal,
    })

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) throw new Error(`HTTP ${res.status} bez přesměrování`)
      url = parseHttpUrl(new URL(location, url).toString())
      continue
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const length = Number(res.headers.get('content-length') ?? 0)
    if (length > MAX_BYTES) throw new Error('Stránka je příliš velká')
    const text = await res.text()
    if (text.length > MAX_BYTES) throw new Error('Stránka je příliš velká')
    return text
  }

  throw new Error('Příliš mnoho přesměrování')
}

function parseHttpUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('Neplatná URL adresa')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Podporované jsou jen adresy http(s)')
  }
  if (url.username || url.password) throw new Error('URL nesmí obsahovat přihlašovací údaje')
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('Nepodporovaný port')
  return url
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host)
    ? [host]
    : (await lookup(host, { all: true, verbatim: true })).map((a) => a.address)

  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw new Error('Adresa míří do neveřejné sítě')
  }
}

function isPrivateAddress(address: string): boolean {
  const v4 = address.startsWith('::ffff:') ? address.slice(7) : address
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT
      (a === 169 && b === 254) || // link-local, cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224 // multicast + rezervované
    )
  }

  const v6 = address.toLowerCase()
  return (
    v6 === '::' ||
    v6 === '::1' ||
    v6.startsWith('fc') ||
    v6.startsWith('fd') || // unique local (Railway private network)
    v6.startsWith('fe8') ||
    v6.startsWith('fe9') ||
    v6.startsWith('fea') ||
    v6.startsWith('feb') || // link-local
    v6.startsWith('ff') || // multicast
    v6.startsWith('64:ff9b:') // NAT64 → může mířit na privátní IPv4
  )
}
