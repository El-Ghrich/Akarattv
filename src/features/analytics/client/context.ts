import type { AnalyticsDeviceClass, AnalyticsReferrerType } from '../types'

const SEARCH_HOSTS = [
  'google.com',
  'bing.com',
  'yahoo.com',
  'duckduckgo.com',
  'brave.com',
  'ecosia.org',
]

const SOCIAL_HOSTS = [
  'facebook.com',
  'instagram.com',
  'twitter.com',
  'x.com',
  't.co',
  'linkedin.com',
  'whatsapp.com',
  'telegram.me',
  't.me',
  'tiktok.com',
  'reddit.com',
  'youtube.com',
  'snapchat.com',
]

const hostnameOf = (raw: string): string | null => {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}

const matchesHost = (hostname: string, hosts: readonly string[]): boolean =>
  hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))

export function deviceClassFromWidth(width: number): AnalyticsDeviceClass {
  if (!Number.isFinite(width) || width < 640) return 'mobile'
  if (width < 1024) return 'tablet'

  return 'desktop'
}

/**
 * Only the classification leaves the browser. The raw referrer URL is never
 * included in an analytics event.
 */
export function referrerTypeFrom(
  referrer: string | undefined | null,
  origin: string,
): AnalyticsReferrerType {
  const raw = (referrer ?? '').trim()
  if (!raw) return 'direct'

  const hostname = hostnameOf(raw)
  if (!hostname) return 'other'

  const current = hostnameOf(origin)
  if (current && (hostname === current || hostname.endsWith(`.${current}`))) return 'internal'

  if (matchesHost(hostname, SEARCH_HOSTS)) return 'search'
  if (matchesHost(hostname, SOCIAL_HOSTS)) return 'social'

  return 'other'
}
