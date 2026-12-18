import { isLocale } from '@/features/search/lib/searchRequest'
import type { Locale } from '@/i18n/routing'

export type SubscribeRequest = {
  email: string
  locale: Locale
  source: string
}

export type SubscribeRequestResult =
  | { ok: true; value: SubscribeRequest }
  | { ok: false; error: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const normalizeEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return null
  return email
}

const normalizeSource = (value: unknown): string => {
  if (typeof value !== 'string') return 'website'
  const source = value.trim().slice(0, 64)
  return source || 'website'
}

export function parseSubscribeRequest(body: unknown): SubscribeRequestResult {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const email = normalizeEmail(record.email)
  if (!email) return { ok: false, error: 'Invalid email.' }

  const locale = typeof record.locale === 'string' ? record.locale.trim() : ''
  if (!isLocale(locale)) return { ok: false, error: 'Unsupported locale.' }

  return { ok: true, value: { email, locale, source: normalizeSource(record.source) } }
}
