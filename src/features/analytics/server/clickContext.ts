import type { AnalyticsDeviceClass } from '../types'

import { isInternalPagePath } from './validate'

const CONSENT_COOKIE = 'akarat-consent'
const TABLET_UA = /iPad|Tablet/i
const MOBILE_UA = /iPhone|iPod|Android|Mobile/i

export function deviceClassFromUserAgent(userAgent: string | null | undefined): AnalyticsDeviceClass {
  const raw = userAgent ?? ''

  if (TABLET_UA.test(raw)) return 'tablet'
  if (MOBILE_UA.test(raw)) return 'mobile'

  return 'desktop'
}

const normalizedPath = (
  raw: string | undefined | null,
  origin: string,
): string | undefined => {
  if (!raw) return undefined

  try {
    const url = new URL(raw, origin)
    if (url.origin !== origin) return undefined

    const pathname = url.pathname

    return pathname && !isInternalPagePath(pathname) ? pathname : undefined
  } catch {
    return undefined
  }
}

/** Accepts a path from the link or a same-origin referrer, never a remote URL. */
export function pagePathFromClickRequest({
  origin,
  pagePath,
  referer,
}: {
  origin: string
  pagePath?: string
  referer?: string | null
}): string {
  if (pagePath) return normalizedPath(pagePath, origin) ?? '/'

  return normalizedPath(referer, origin) ?? '/'
}

export function consentGrantedFromCookie(cookie: string | null | undefined): boolean {
  if (!cookie) return false

  return cookie
    .split(';')
    .map((entry) => entry.trim())
    .some((entry) => entry === `${CONSENT_COOKIE}=granted`)
}
