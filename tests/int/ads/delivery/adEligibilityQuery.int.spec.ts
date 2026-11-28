import { describe, expect, it } from 'vitest'

import { SLOT } from './fixtures'
import { buildAdEligibilityWhere } from '@/features/ads/lib/adEligibilityQuery'

const NOW = new Date('2026-06-15T12:00:00.000Z')

type Clause = Record<string, unknown>

const clausesOf = (value: unknown): Clause[] => {
  if (!value || typeof value !== 'object') return []

  const node = value as Record<string, unknown>

  return [
    ...(Array.isArray(node.and) ? node.and.flatMap(clausesOf) : []),
    ...(Array.isArray(node.or) ? node.or.flatMap(clausesOf) : []),
    ...Object.entries(node).filter(([key]) => !['and', 'or'].includes(key)).map(([key, condition]) => ({ [key]: condition })),
  ]
}

const conditionsFor = (where: unknown, field: string): unknown[] =>
  clausesOf(where)
    .filter((clause) => field in clause)
    .map((clause) => clause[field])

describe('ad eligibility query', () => {
  it('filters status, slot and the date window at query time', () => {
    const where = buildAdEligibilityWhere({ locale: 'ar', now: NOW, slot: SLOT })

    expect(conditionsFor(where, 'identity.status')).toEqual([{ equals: 'active' }])
    expect(conditionsFor(where, 'identity.slot')).toEqual([{ equals: SLOT }])
    expect(conditionsFor(where, 'delivery.startDate')).toEqual([
      { less_than_equal: NOW.toISOString() },
    ])
    expect(conditionsFor(where, 'delivery.endDate')).toEqual([
      { greater_than_equal: NOW.toISOString() },
    ])
  })

  it('uses the injected now instead of reading the clock', () => {
    const earlier = buildAdEligibilityWhere({
      locale: 'ar',
      now: new Date('2026-01-01T00:00:00.000Z'),
      slot: SLOT,
    })
    const later = buildAdEligibilityWhere({
      locale: 'ar',
      now: new Date('2026-12-31T00:00:00.000Z'),
      slot: SLOT,
    })

    expect(JSON.stringify(earlier)).not.toBe(JSON.stringify(later))
  })

  it('includes untargeted and locale-matched ads, excluding other locales', () => {
    const where = buildAdEligibilityWhere({ locale: 'fr', now: NOW, slot: SLOT })

    expect(conditionsFor(where, 'targeting.locale')).toEqual(
      expect.arrayContaining([
        { equals: 'fr' },
        { exists: false },
      ]),
    )
    expect(JSON.stringify(where)).not.toContain('"equals":"ar"')
  })

  it('includes untargeted and category-matched ads when a category is present', () => {
    const where = buildAdEligibilityWhere({
      categoryIDs: [7, 9],
      locale: 'ar',
      now: NOW,
      slot: SLOT,
    })

    expect(conditionsFor(where, 'targeting.categories')).toEqual(
      expect.arrayContaining([
        { in: [7, 9] },
        { exists: false },
      ]),
    )
  })

  it('excludes category-targeted ads when no category was requested', () => {
    const where = buildAdEligibilityWhere({ locale: 'ar', now: NOW, slot: SLOT })

    expect(conditionsFor(where, 'targeting.categories')).toEqual([{ exists: false }])
  })

  it('does not require a payload instance to build the query', () => {
    expect(() =>
      buildAdEligibilityWhere({ locale: 'ar', now: NOW, slot: SLOT }),
    ).not.toThrow()
  })
})
