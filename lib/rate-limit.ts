// Jednoduchý rate limit v paměti procesu (Railway běží v jedné instanci).
// Při více instancích by bylo potřeba sdílené úložiště.

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

/** Vrátí true, pokud je požadavek v limitu; jinak false. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    if (buckets.size > 10_000) prune(now)
    return true
  }

  bucket.count++
  return bucket.count <= limit
}

/** Ověří, zda klíč už limit překročil, aniž by započítal další pokus. */
export function isLimited(key: string, limit: number): boolean {
  const bucket = buckets.get(key)
  return !!bucket && bucket.resetAt > Date.now() && bucket.count >= limit
}

function prune(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

// Railway nastavuje X-Real-IP; první položku X-Forwarded-For si klient může podvrhnout,
// proto jako zálohu bereme poslední (přidanou proxy).
export function clientIp(req: Request): string {
  return (
    req.headers.get('x-real-ip')?.trim() ||
    req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ||
    'unknown'
  )
}
