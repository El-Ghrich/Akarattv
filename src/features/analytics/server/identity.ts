import { createHash, createHmac } from 'node:crypto'

const analyticsSecret = () => process.env.ANALYTICS_EVENT_SECRET || process.env.PAYLOAD_SECRET || ''

const hmacHex = (value: string): string =>
  createHmac('sha256', analyticsSecret()).update(value).digest('hex')

export function getClientIP(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')

  if (forwarded) return forwarded.split(',')[0]?.trim().slice(0, 64) || 'unknown'

  return headers.get('x-real-ip')?.trim().slice(0, 64) || 'unknown'
}

/** Stable bucket key for rate limiting. Only this hash is stored. */
export function ipRateLimitHash(ip: string): string {
  return hmacHex(`rate:${ip}`).slice(0, 32)
}

/** Derived from a secret and the UTC date; never written to the database. */
export function dailySalt(now: Date): string {
  return hmacHex(`daily:${now.toISOString().slice(0, 10)}`)
}

/** IP + UA + daily salt, reduced to a 128-bit anonymous visitor identifier. */
export function visitorHash(ip: string, userAgent: string | null, now: Date): string {
  return createHash('sha256')
    .update(`${ip}|${userAgent ?? ''}|${dailySalt(now)}`)
    .digest('hex')
    .slice(0, 32)
}

export function countryFromHeaders(headers: Headers): string | null {
  const candidates = [
    headers.get('x-vercel-ip-country'),
    headers.get('cf-ipcountry'),
    headers.get('x-country-code'),
  ]

  for (const candidate of candidates) {
    const value = candidate?.trim().toUpperCase()
    if (value && /^[A-Z]{2}$/.test(value)) return value
  }

  return 'XX'
}
