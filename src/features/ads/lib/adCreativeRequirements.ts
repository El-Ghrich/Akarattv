import type { AdDisplayConfig, AdSlotDefinition } from '@/features/ads/content/types'

export type CreativeRequirement = {
  aspectRatio: string
  idealHeight: number
  idealWidth: number
  minWidth: number
}

export type CreativeRequirements = {
  desktop: CreativeRequirement | null
  mobile: CreativeRequirement | null
}

export type CreativeBreakpoint = 'desktop' | 'mobile'

const greatestCommonDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestCommonDivisor(b, a % b)

const parseRatio = (aspectRatio: string): { height: number; width: number } => {
  const [rawWidth, rawHeight] = aspectRatio.split('/')
  const width = Number(rawWidth)
  const height = Number(rawHeight)

  return {
    height: Number.isFinite(height) && height > 0 ? height : 1,
    width: Number.isFinite(width) && width > 0 ? width : 1,
  }
}

const canonicalRatio = (width: number, height: number): string => {
  const divisor = greatestCommonDivisor(Math.round(width), Math.round(height)) || 1

  return `${Math.round(width) / divisor} / ${Math.round(height) / divisor}`
}

/** Short, human-friendly ratio used in validation messages and admin help. */
export function formatAspectRatio(aspectRatio: string): string {
  const { height, width } = parseRatio(aspectRatio)

  if (width <= 16 && height <= 16) return `${width}:${height}`

  if (width >= height) return `${(width / height).toFixed(2)}:1`

  return `${width}:${height}`
}

const ratioHeight = (aspectRatio: string, width: number): number => {
  const ratio = parseRatio(aspectRatio)

  return Math.round((width * ratio.height) / ratio.width)
}

const requirementFor = (
  display: AdDisplayConfig,
  minWidth: number,
): CreativeRequirement | null => {
  if (display === 'hidden') return null

  if ('width' in display && 'height' in display) {
    const ratio = display.aspectRatio
      ? parseRatio(display.aspectRatio)
      : { height: display.height, width: display.width }

    return {
      aspectRatio: canonicalRatio(ratio.width, ratio.height),
      idealHeight: display.height * 2,
      idealWidth: display.width * 2,
      minWidth,
    }
  }

  const parsedRatio = parseRatio(display.aspectRatio)

  return {
    aspectRatio: canonicalRatio(parsedRatio.width, parsedRatio.height),
    idealHeight: ratioHeight(display.aspectRatio, minWidth),
    idealWidth: minWidth,
    minWidth,
  }
}

/**
 * Creatives are uploaded at 2x their largest displayed size. Desktops use the
 * slot-wide minimum; mobiles use their own 2x width so a small mobile creative
 * is not rejected just because the desktop creative needs more pixels.
 */
export function creativeRequirements(slot: AdSlotDefinition): CreativeRequirements {
  const desktop = requirementFor(slot.display.desktop, slot.minUploadWidth)
  const mobileRequirement = requirementFor(slot.display.mobile, slot.minUploadWidth)
  const mobile = mobileRequirement
    ? { ...mobileRequirement, minWidth: mobileRequirement.idealWidth }
    : null

  return { desktop, mobile }
}

/** The registry decides whether a slot needs one creative or one per breakpoint. */
export function requiredBreakpoints(slot: AdSlotDefinition): CreativeBreakpoint[] {
  const { desktop, mobile } = creativeRequirements(slot)
  const available = [
    ...(desktop ? (['desktop'] as const) : []),
    ...(mobile ? (['mobile'] as const) : []),
  ]

  if (available.length < 2 || !desktop || !mobile) return available

  return desktop.aspectRatio === mobile.aspectRatio && desktop.minWidth === mobile.minWidth
    ? ['desktop']
    : ['desktop', 'mobile']
}

const describe = (breakpoint: CreativeBreakpoint, requirement: CreativeRequirement | null) => {
  if (!requirement) return `${breakpoint} hidden — ${breakpoint} not required`

  return `${breakpoint}: ${formatAspectRatio(requirement.aspectRatio)}, at least ${requirement.minWidth}px wide`
}

/** Short help text for the admin slot picker. */
export function slotHelpText(slot: AdSlotDefinition): string {
  const requirements = creativeRequirements(slot)
  const required = requiredBreakpoints(slot)
  const placement =
    slot.placement.region ?? slot.placement.position ?? slot.placement.note ?? 'see frontend'

  return [
    slot.label.en,
    describe('desktop', requirements.desktop),
    describe('mobile', requirements.mobile),
    ...(required.length === 1 ? ['one creative is enough'] : []),
    `placement: ${placement}`,
  ].join(' — ')
}
