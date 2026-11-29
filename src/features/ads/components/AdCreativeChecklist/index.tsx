'use client'

import { useField } from '@payloadcms/ui'

import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import { requiredBreakpoints } from '@/features/ads/lib/adCreativeRequirements'

const selectedSlot = (value: unknown): AdSlotKey | null =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(adSlots, value)
    ? (value as AdSlotKey)
    : null

const hasValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false
  if (typeof value === 'object' && 'id' in value) {
    return (value as { id?: unknown }).id !== undefined
  }

  return true
}

/** Small publish checklist so missing breakpoints are obvious in the admin UI. */
export function AdCreativeChecklist() {
  const { value: slotValue } = useField<unknown>({ path: 'identity.slot' })
  const { value: desktopValue } = useField<unknown>({ path: 'creatives.desktopCreative' })
  const { value: mobileValue } = useField<unknown>({ path: 'creatives.mobileCreative' })
  const slotKey = selectedSlot(slotValue)

  if (!slotKey) {
    return <p className="field-description">Choose a slot to see the creative checklist.</p>
  }

  const slot = adSlots[slotKey]
  const desktop = hasValue(desktopValue)
  const mobile = hasValue(mobileValue)
  const required = requiredBreakpoints(slot)

  const note =
    required.length === 1
      ? 'One creative is enough for this slot.'
      : desktop && mobile
        ? 'This ad can show on desktop and mobile.'
        : 'Add the missing creative before publishing.'

  return (
    <div className="field-description" style={{ marginBlockEnd: '0.5rem' }}>
      <p style={{ margin: 0 }}>
        Desktop {desktop ? '✓' : '✗'} — Mobile {mobile ? '✓' : '✗'}
      </p>
      <p style={{ margin: 0 }}>{note}</p>
    </div>
  )
}
