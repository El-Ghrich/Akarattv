'use client'

import { useField, useFieldPath } from '@payloadcms/ui'

import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import { slotHelpText } from '@/features/ads/lib/adCreativeRequirements'

/** Field description for the slot picker: shows the selected slot's requirements. */
export function AdSlotHelp() {
  const path = useFieldPath()
  const { value } = useField<unknown>({ path })

  const slot =
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(adSlots, value)
      ? adSlots[value as AdSlotKey]
      : undefined

  return (
    <p className="field-description" style={{ marginTop: '0.5rem' }}>
      {slot
        ? slotHelpText(slot)
        : 'Choose a slot to see its required creative sizes and placement.'}
    </p>
  )
}
