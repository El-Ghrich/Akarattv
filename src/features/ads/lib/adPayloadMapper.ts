import { adsCopy } from '@/features/ads/content/adsCopy'
import type { Locale } from '@/i18n/routing'

import { validateHttpsUrl } from './adUrlValidation'

/** The only ad fields a browser is allowed to see. */
export type PublicAd = {
  id: number
  desktopAlt?: string
  desktopImageUrl?: string
  label: string
  link: string
  mobileAlt?: string
  mobileImageUrl?: string
  weight: number
}

const LOCALIZED_FALLBACKS: readonly string[] = ['en', 'ar', 'fr']

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

const localizedText = (value: unknown, locale: Locale): string | undefined => {
  if (typeof value === 'string') return value.trim() || undefined

  const record = asRecord(value)
  const candidates = [locale, ...LOCALIZED_FALLBACKS.filter((item) => item !== locale)]

  for (const candidate of candidates) {
    const text = record[candidate]
    if (typeof text === 'string' && text.trim()) return text.trim()
  }

  return undefined
}

type Creative = { alt: string; url: string }

const creative = (value: unknown, locale: Locale): Creative | null => {
  const record = asRecord(value)
  const url = record.url
  const alt = localizedText(record.alt, locale)

  if (typeof url !== 'string' || !url.trim() || !alt) return null

  return { alt, url: url.trim() }
}

/**
 * Builds a deny-by-default DTO. Internal notes, advertiser contacts, targeting
 * and timestamps never enter this object, so the endpoint cannot leak them.
 */
export function toPublicAd(doc: unknown, locale: Locale): PublicAd | null {
  const record = asRecord(doc)
  const id = record.id
  const creatives = asRecord(record.creatives)
  const delivery = asRecord(record.delivery)

  const desktop = creative(creatives.desktopCreative, locale)
  const mobile = creative(creatives.mobileCreative, locale)
  const link = delivery.destinationUrl
  const label = localizedText(delivery.labelText, locale) ?? adsCopy[locale].marker
  const weight = delivery.weight

  if (
    typeof id !== 'number' ||
    (!desktop && !mobile) ||
    typeof link !== 'string' ||
    validateHttpsUrl(link) !== true ||
    typeof weight !== 'number' ||
    !Number.isFinite(weight) ||
    weight <= 0
  ) {
    return null
  }

  return {
    id,
    ...(desktop ? { desktopAlt: desktop.alt, desktopImageUrl: desktop.url } : {}),
    label,
    link,
    ...(mobile ? { mobileAlt: mobile.alt, mobileImageUrl: mobile.url } : {}),
    weight,
  }
}
