import { routing, type Locale } from '@/i18n/routing'

export const SEARCH_MIN_QUERY_LENGTH = 2
export const SEARCH_MAX_QUERY_LENGTH = 100
export const SEARCH_DEFAULT_LIMIT = 8
export const SEARCH_MAX_LIMIT = 20

export type SearchRequest = {
  limit: number
  locale: Locale
  q: string
}

export type SearchRequestResult =
  | { ok: true; value: SearchRequest }
  | { ok: false; error: string }

export const isLocale = (value: string): value is Locale =>
  (routing.locales as readonly string[]).includes(value)

export function parseSearchRequest(params: URLSearchParams): SearchRequestResult {
  const rawLocale = params.get('locale')?.trim() ?? ''
  if (!isLocale(rawLocale)) return { ok: false, error: 'Unsupported locale.' }

  const q = params.get('q')?.trim() ?? ''
  if (q.length < SEARCH_MIN_QUERY_LENGTH || q.length > SEARCH_MAX_QUERY_LENGTH) {
    return { ok: false, error: 'Invalid search query.' }
  }

  const rawLimit = Number(params.get('limit') ?? SEARCH_DEFAULT_LIMIT)
  const limit = Number.isFinite(rawLimit)
    ? Math.min(SEARCH_MAX_LIMIT, Math.max(1, Math.floor(rawLimit)))
    : SEARCH_DEFAULT_LIMIT

  return { ok: true, value: { limit, locale: rawLocale, q } }
}

export function buildSearchRequestUrl({
  locale,
  q,
  limit,
}: {
  locale: Locale
  q: string
  limit?: number
}): string {
  const params = new URLSearchParams({ locale, q })
  if (limit) params.set('limit', String(limit))
  return `/api/search?${params.toString()}`
}
