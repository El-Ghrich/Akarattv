import { describe, expect, it } from 'vitest'

import { duplicateAdData } from '@/features/ads/lib/adDuplicate'

const original = {
  createdAt: '2026-01-01T10:00:00.000Z',
  desktopCreative: 11,
  destinationUrl: 'https://example.com',
  endDate: '2026-02-01T00:00:00.000Z',
  id: 7,
  internalName: 'Summer campaign',
  labelText: { ar: 'إعلان', fr: 'Publicité' },
  mobileCreative: 12,
  slot: 'top-banner',
  startDate: '2026-01-01T00:00:00.000Z',
  status: 'active',
  updatedAt: '2026-01-05T10:00:00.000Z',
  advertiser: 3,
  weight: 5,
}

describe('duplicateAdData', () => {
  it('returns a separate draft copy with a marked name', () => {
    const copy = duplicateAdData(original)

    expect(copy.internalName).toBe('Summer campaign (copy)')
    expect(copy.status).toBe('draft')
    expect(copy).not.toBe(original)
  })

  it('drops database and audit fields', () => {
    const copy = duplicateAdData(original)

    expect(copy).not.toHaveProperty('id')
    expect(copy).not.toHaveProperty('createdAt')
    expect(copy).not.toHaveProperty('updatedAt')
  })

  it('clears dates so the editor chooses the renewal period', () => {
    const copy = duplicateAdData(original)

    expect(copy.startDate).toBeUndefined()
    expect(copy.endDate).toBeUndefined()
  })

  it('keeps the creative, targeting and delivery configuration', () => {
    const copy = duplicateAdData(original)

    expect(copy).toMatchObject({
      advertiser: 3,
      desktopCreative: 11,
      destinationUrl: 'https://example.com',
      labelText: { ar: 'إعلان', fr: 'Publicité' },
      mobileCreative: 12,
      slot: 'top-banner',
      weight: 5,
    })
  })

  it('does not mutate the original ad', () => {
    const snapshot = { ...original }
    duplicateAdData(original)

    expect(original).toEqual(snapshot)
  })

  it('handles an already-suffixed name without stacking copies', () => {
    const copy = duplicateAdData({ ...original, internalName: 'Summer campaign (copy)' })

    expect(copy.internalName).toBe('Summer campaign (copy)')
  })
})
