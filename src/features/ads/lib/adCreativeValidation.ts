import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import type { AdSlotDefinition } from '@/features/ads/content/types'

import {
  creativeRequirements,
  formatAspectRatio,
  type CreativeBreakpoint,
} from './adCreativeRequirements'

export type { CreativeBreakpoint } from './adCreativeRequirements'

type SizeCheck = {
  breakpoint: CreativeBreakpoint
  height: unknown
  slot: AdSlotDefinition
  width: unknown
}

type FileCheck = {
  breakpoint: CreativeBreakpoint
  filesize?: unknown
  mimeType?: unknown
  slot: AdSlotDefinition
}

const BANNER_LIMIT_BYTES = 500 * 1024
const POPUP_LIMIT_BYTES = 1024 * 1024
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
])

const sizeError = (
  slot: AdSlotDefinition,
  breakpoint: CreativeBreakpoint,
  ratio: string,
  minWidth: number,
  actual: string,
): string =>
  `${slot.label.en} ${breakpoint} creative needs a ${ratio} image, at least ${minWidth}px wide. Yours is ${actual}.`

export function validateCreativeSize({
  breakpoint,
  height,
  slot,
  width,
}: SizeCheck): true | string {
  const requirement = creativeRequirements(slot)[breakpoint]

  // A hidden breakpoint has no creative to check.
  if (!requirement) return true

  const ratio = formatAspectRatio(requirement.aspectRatio)
  const actual =
    typeof width === 'number' && typeof height === 'number'
      ? `${width}×${height}`
      : 'unknown dimensions'

  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    height <= 0
  ) {
    return sizeError(slot, breakpoint, ratio, requirement.minWidth, actual)
  }

  const [rawRatioWidth, rawRatioHeight] = requirement.aspectRatio.split('/')
  const ratioWidth = Number(rawRatioWidth)
  const ratioHeight = Number(rawRatioHeight)
  const expectedRatio = ratioWidth / ratioHeight
  const actualRatio = width / height
  const difference = Math.abs(actualRatio - expectedRatio) / expectedRatio

  if (difference > 0.02) {
    return sizeError(slot, breakpoint, ratio, requirement.minWidth, actual)
  }

  if (width < requirement.minWidth) {
    return sizeError(slot, breakpoint, ratio, requirement.minWidth, actual)
  }

  return true
}

/**
 * Payload's global upload limit is deliberately generous for article media, so
 * ad creatives get their own tighter cap. Missing metadata is ignored rather
 * than treated as invalid because older Media rows may not have it populated.
 */
export function validateCreativeFile({
  breakpoint,
  filesize,
  mimeType,
  slot,
}: FileCheck): true | string {
  const requirement = creativeRequirements(slot)[breakpoint]
  if (!requirement) return true

  if (typeof mimeType === 'string' && !ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())) {
    return `${slot.label.en} ${breakpoint} creative cannot use ${mimeType}. Use JPG, PNG, WebP, AVIF or GIF.`
  }

  const limit = slot.kind === 'overlay-modal' ? POPUP_LIMIT_BYTES : BANNER_LIMIT_BYTES
  const limitLabel = slot.kind === 'overlay-modal' ? '1 MB' : '500 KB'

  if (typeof filesize === 'number' && Number.isFinite(filesize) && filesize > limit) {
    return `${slot.label.en} ${breakpoint} creative is ${Math.round(filesize / 1024)}KB. The limit is ${limitLabel}.`
  }

  return true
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
