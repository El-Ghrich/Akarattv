import { describe, expect, it } from 'vitest'

import { pickAdByWeight } from '@/features/ads/lib/adWeightedPick'

const ads = Object.freeze([
  Object.freeze({ id: 'a', weight: 3 }),
  Object.freeze({ id: 'b', weight: 1 }),
])

describe('weighted ad selection', () => {
  it('returns null for an empty list', () => {
    expect(pickAdByWeight([], 0)).toBe(null)
  })

  it('returns the only ad regardless of the random value', () => {
    const only = Object.freeze([Object.freeze({ id: 'only', weight: 1 })])

    expect(pickAdByWeight(only, 0)).toMatchObject({ id: 'only' })
    expect(pickAdByWeight(only, 0.999)).toMatchObject({ id: 'only' })
  })

  it('respects weight boundaries', () => {
    expect(pickAdByWeight(ads, 0)).toMatchObject({ id: 'a' })
    expect(pickAdByWeight(ads, 0.7499)).toMatchObject({ id: 'a' })
    expect(pickAdByWeight(ads, 0.75)).toMatchObject({ id: 'b' })
    expect(pickAdByWeight(ads, 0.9999)).toMatchObject({ id: 'b' })
  })

  it('ignores non-positive and non-finite weights', () => {
    const mixed = [
      { id: 'zero', weight: 0 },
      { id: 'negative', weight: -4 },
      { id: 'nan', weight: Number.NaN },
      { id: 'valid', weight: 2 },
    ]

    expect(pickAdByWeight(mixed, 0.5)).toMatchObject({ id: 'valid' })
  })

  it('returns null when no ad has a usable weight', () => {
    const invalid = [
      { id: 'missing' },
      { id: 'zero', weight: 0 },
      { id: 'bad', weight: 'heavy' },
    ]

    expect(pickAdByWeight(invalid, 0.5)).toBe(null)
  })

  it('does not mutate the input', () => {
    const before = JSON.stringify(ads)

    pickAdByWeight(ads, 0.5)

    expect(JSON.stringify(ads)).toBe(before)
  })
})
