import { describe, expect, it } from 'vitest'

import { adSlotKeys, adSlots } from '@/features/ads/content/adsRegistry'
import { buildSlotOptions } from '@/features/ads/lib/adSlotOptions'

type SlotOption = {
  label: Record<string, string>
  value: string
}

const values = (options: SlotOption[]) => options.map((option) => option.value)

describe('buildSlotOptions', () => {
  it('returns exactly one option for every registry slot', () => {
    const options = buildSlotOptions(adSlots) as SlotOption[]

    expect(options).toHaveLength(adSlotKeys.length)
    expect(values(options)).toEqual(adSlotKeys)
    expect(new Set(values(options)).size).toBe(options.length)
  })

  it('uses stable registry keys as option values', () => {
    const options = buildSlotOptions(adSlots) as SlotOption[]

    for (const option of options) {
      expect(adSlots[option.value as keyof typeof adSlots].key).toBe(option.value)
    }
  })

  it('copies the localized labels from the registry', () => {
    const options = buildSlotOptions(adSlots) as SlotOption[]

    for (const option of options) {
      const slot = adSlots[option.value as keyof typeof adSlots]
      expect(option.label).toEqual(slot.label)
    }
  })

  it('does not hardcode the known slot list', () => {
    const fakeRegistry = {
      'temp-slot': {
        key: 'temp-slot',
        label: { ar: 'مؤقت', en: 'Temporary', fr: 'Temporaire' },
      },
    }

    const options = buildSlotOptions(fakeRegistry as never)

    expect(options).toEqual([
      { label: fakeRegistry['temp-slot'].label, value: 'temp-slot' },
    ])
  })
})
