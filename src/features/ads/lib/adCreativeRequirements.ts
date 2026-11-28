import type { AdDisplayConfig, AdSlotDefinition } from '@/features/ads/content/types'

export type CreativeRequirement = {
  aspectRatio?: string
  height: number
  width: number
}

export type CreativeRequirements = {
  desktop: CreativeRequirement | null
  mobile: CreativeRequirement | null
}

const ratioHeight = (aspectRatio: string, width: number): number => {
  const parts = aspectRatio.split('/')
  const ratioWidth = Number(parts[0] ?? 0)
  const ratioHeight = Number(parts[1] ?? 0)

  if (!Number.isFinite(ratioWidth) || !Number.isFinite(ratioHeight) || ratioWidth <= 0) {
    return width
  }

  return Math.round((width * ratioHeight) / ratioWidth)
}

const requirementFor = (
  display: AdDisplayConfig,
  slotWidth: number,
): CreativeRequirement | null => {
  if (display === 'hidden') return null

  if ('width' in display && 'height' in display) {
    return {
      ...(display.aspectRatio ? { aspectRatio: display.aspectRatio } : {}),
      height: display.height * 2,
      width: display.width * 2,
    }
  }

  return {
    aspectRatio: display.aspectRatio,
    height: ratioHeight(display.aspectRatio, slotWidth),
    width: slotWidth,
  }
}

/** Creatives are uploaded at 2x their largest displayed size. */
export function creativeRequirements(slot: AdSlotDefinition): CreativeRequirements {
  return {
    desktop: requirementFor(slot.display.desktop, slot.minUploadWidth),
    mobile: requirementFor(slot.display.mobile, slot.minUploadWidth),
  }
}

const describe = (breakpoint: string, requirement: CreativeRequirement | null): string => {
  if (!requirement) return `${breakpoint}: hidden`

  const ratio = requirement.aspectRatio ? ` (${requirement.aspectRatio})` : ''

  return `${breakpoint}: ${requirement.width} × ${requirement.height} px${ratio}`
}

/** Short help text for the admin slot picker. */
export function slotHelpText(slot: AdSlotDefinition): string {
  const requirements = creativeRequirements(slot)
  const placement =
    slot.placement.region ?? slot.placement.position ?? slot.placement.note ?? 'see frontend'

  return [
    slot.label.en,
    describe('desktop', requirements.desktop),
    describe('mobile', requirements.mobile),
    `placement: ${placement}`,
  ].join(' — ')
}
