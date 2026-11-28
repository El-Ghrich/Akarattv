import { describe, expect, it } from 'vitest'

import { validateAdDates } from '@/features/ads/lib/adDateValidation'

describe('validateAdDates', () => {
  it('accepts an end date after the start date', () => {
    expect(
      validateAdDates({ endDate: '2026-02-01T00:00:00.000Z', startDate: '2026-01-01T00:00:00.000Z' }),
    ).toBe(true)
  })

  it('accepts Date objects', () => {
    expect(
      validateAdDates({
        endDate: new Date('2026-02-01T00:00:00.000Z'),
        startDate: new Date('2026-01-01T00:00:00.000Z'),
      }),
    ).toBe(true)
  })

  it('rejects an end date equal to the start date', () => {
    const result = validateAdDates({
      endDate: '2026-01-01T00:00:00.000Z',
      startDate: '2026-01-01T00:00:00.000Z',
    })

    expect(typeof result).toBe('string')
    expect(String(result).toLowerCase()).toContain('after')
  })

  it('rejects an end date before the start date', () => {
    const result = validateAdDates({
      endDate: '2025-12-31T00:00:00.000Z',
      startDate: '2026-01-01T00:00:00.000Z',
    })

    expect(typeof result).toBe('string')
    expect(String(result).toLowerCase()).toContain('after')
  })

  it('rejects missing dates', () => {
    for (const dates of [
      { endDate: '2026-02-01', startDate: undefined },
      { endDate: undefined, startDate: '2026-01-01' },
      { endDate: undefined, startDate: undefined },
    ]) {
      expect(typeof validateAdDates(dates)).toBe('string')
    }
  })

  it('rejects invalid dates without throwing', () => {
    for (const dates of [
      { endDate: '2026-02-01', startDate: 'not-a-date' },
      { endDate: 'not-a-date', startDate: '2026-01-01' },
    ]) {
      expect(() => validateAdDates(dates)).not.toThrow()
      expect(typeof validateAdDates(dates)).toBe('string')
    }
  })

  it('mentions both fields in the error message', () => {
    const message = String(
      validateAdDates({ endDate: '2026-01-01', startDate: '2026-02-01' }),
    ).toLowerCase()

    expect(message).toContain('start')
    expect(message).toContain('end')
  })
})
