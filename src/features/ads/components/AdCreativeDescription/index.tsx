'use client'

import { useField } from '@payloadcms/ui'

import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import {
  creativeRequirements,
  formatAspectRatio,
  requiredBreakpoints,
  type CreativeBreakpoint,
} from '@/features/ads/lib/adCreativeRequirements'

const selectedSlot = (value: unknown): AdSlotKey | null =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(adSlots, value)
    ? (value as AdSlotKey)
    : null

function CreativeDescription({ breakpoint }: { breakpoint: CreativeBreakpoint }) {
  const { value } = useField<unknown>({ path: 'identity.slot' })
  const slotKey = selectedSlot(value)

  if (!slotKey) {
    return <p className="field-description">Choose a slot to see its creative requirement.</p>
  }

  const slot = adSlots[slotKey]
  const requirement = creativeRequirements(slot)[breakpoint]
  const required = requiredBreakpoints(slot).includes(breakpoint)

  if (!requirement) {
    return <p className="field-description">Not required for this slot — {breakpoint} is hidden.</p>
  }

  const summary = `${formatAspectRatio(requirement.aspectRatio)}, at least ${requirement.minWidth}px wide`

  return (
    <p className="field-description">
      {required ? 'Required' : 'Optional'}: {summary}.
    </p>
  )
}

export function DesktopCreativeDescription() {
  return <CreativeDescription breakpoint="desktop" />
}

export function MobileCreativeDescription() {
  return <CreativeDescription breakpoint="mobile" />
}
