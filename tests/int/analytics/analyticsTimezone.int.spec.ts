import { describe, expect, it } from 'vitest'

import {
  addCasablancaDays,
  casablancaDayBounds,
  casablancaDayFor,
  casablancaDayKey,
} from '@/features/analytics/server/timezone'

// These dates precede Morocco's permanent UTC+0 change on 2026-09-20 and are
// stable across ICU/tzdata versions.
describe('Africa/Casablanca day boundaries', () => {
  it('uses the local calendar day, not the UTC day', () => {
    expect(casablancaDayKey(new Date('2026-01-14T23:30:00.000Z'))).toBe('2026-01-15')
    expect(casablancaDayKey(new Date('2026-01-15T22:59:59.999Z'))).toBe('2026-01-15')
    expect(casablancaDayKey(new Date('2026-01-15T23:00:00.000Z'))).toBe('2026-01-16')
  })

  it('returns half-open UTC bounds during standard time', () => {
    const day = casablancaDayBounds('2026-01-15')

    expect(day).toEqual({
      day: '2026-01-15',
      startUtc: new Date('2026-01-14T23:00:00.000Z'),
      endUtc: new Date('2026-01-15T23:00:00.000Z'),
    })
  })

  it('uses UTC+0 during Ramadan instead of a hardcoded offset', () => {
    const day = casablancaDayBounds('2026-03-01')

    expect(day.startUtc).toEqual(new Date('2026-03-01T00:00:00.000Z'))
    expect(day.endUtc).toEqual(new Date('2026-03-02T00:00:00.000Z'))
  })

  it('handles the 25-hour day when Morocco leaves Ramadan time', () => {
    const day = casablancaDayBounds('2026-02-15')

    expect(day.startUtc).toEqual(new Date('2026-02-14T23:00:00.000Z'))
    expect(day.endUtc).toEqual(new Date('2026-02-16T00:00:00.000Z'))
  })

  it('handles the 23-hour day when Morocco enters Ramadan time', () => {
    const day = casablancaDayBounds('2026-03-22')

    expect(day.startUtc).toEqual(new Date('2026-03-22T00:00:00.000Z'))
    expect(day.endUtc).toEqual(new Date('2026-03-22T23:00:00.000Z'))
  })

  it('combines a local day with its UTC window', () => {
    const day = casablancaDayFor(new Date('2026-01-14T23:30:00.000Z'))

    expect(day).toEqual({
      day: '2026-01-15',
      startUtc: new Date('2026-01-14T23:00:00.000Z'),
      endUtc: new Date('2026-01-15T23:00:00.000Z'),
    })
  })

  it('adds calendar days without drifting across month or year boundaries', () => {
    expect(addCasablancaDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addCasablancaDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('rejects malformed day keys', () => {
    expect(() => casablancaDayBounds('2026-3-1')).toThrow('YYYY-MM-DD')
    expect(() => addCasablancaDays('not-a-day', 1)).toThrow('YYYY-MM-DD')
  })
})
