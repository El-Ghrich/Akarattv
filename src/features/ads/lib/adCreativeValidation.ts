import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import type { AdSlotDefinition } from '@/features/ads/content/types'

import { creativeRequirements } from './adCreativeRequirements'

export type CreativeBreakpoint = 'desktop' | 'mobile'

type SizeCheck = {
  breakpoint: CreativeBreakpoint
  height: unknown
  slot: AdSlotDefinition
  width: unknown
}

export function validateCreativeSize({
  breakpoint,
  height,
  slot,
  width,
}: SizeCheck): true | string {
  const requirement = creativeRequirements(slot)[breakpoint]

  // A hidden breakpoint has no creative to check.
  if (!requirement) return true

  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  ) {
    return `${slot.label.en} ${breakpoint} creative must be ${requirement.width} × ${requirement.height} px.`
  }

  if (width === requirement.width && height === requirement.height) return true

  return `${slot.label.en} ${breakpoint} creative must be ${requirement.width} × ${requirement.height} px. Received ${width} × ${height} px.`
}

/**
 * Media.alt is localized, but an ad should not be blocked just because the
 * author only supplied one language. Delivery falls back across locales, so a
 * single usable alt value is enough and every creative still has alt text.
 */
export function validateCreativeAlt(alt: unknown): true | string {
  if (!alt || typeof alt !== 'object' || Array.isArray(alt)) {
    return 'Creative alt text is required in at least one locale.'
  }

  const localized = alt as Record<string, unknown>
  const hasAlt = ['ar', 'fr'].some((locale) => {
    const value = localized[locale]

    return typeof value === 'string' && Boolean(value.trim())
  })

  return hasAlt ? true : 'Creative alt text is required in at least one locale.'
}

export const isAdSlotKey = (value: unknown): value is AdSlotKey =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(adSlots, value)
