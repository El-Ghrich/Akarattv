import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ReportRangeError, resolveReportRange } from '@/features/analytics/lib/reportRange'
import { casablancaDayKey } from '@/features/analytics/server/timezone'

// Keep range assertions independent of the runtime's ICU/tzdata version. The
// real Casablanca conversion is covered by analyticsTimezone.int.spec.ts.
vi.mock('@/features/analytics/server/timezone', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/analytics/server/timezone')>()

  return {
    ...actual,
    casablancaDayKey: vi.fn(() => '2026-11-30'),
  }
})

const localNow = new Date('2026-11-30T23:30:00.000Z')

describe('resolveReportRange', () => {
  beforeEach(() => {
    vi.mocked(casablancaDayKey).mockClear()
  })

  it('uses the Casablanca day derived from now', () => {
    resolveReportRange({}, localNow)

    expect(casablancaDayKey).toHaveBeenCalledWith(localNow)
  })

  it('defaults to the last seven Casablanca days ending today', () => {
    expect(resolveReportRange({}, localNow)).toEqual({
      startDay: '2026-11-24',
      endDay: '2026-11-30',
      days: [
        '2026-11-24',
        '2026-11-25',
        '2026-11-26',
        '2026-11-27',
        '2026-11-28',
        '2026-11-29',
        '2026-11-30',
      ],
    })
  })

  it('keeps an explicit inclusive range in Casablanca calendar days', () => {
    expect(resolveReportRange({ from: '2026-11-01', to: '2026-11-10' }, localNow)).toEqual({
      startDay: '2026-11-01',
      endDay: '2026-11-10',
      days: [
        '2026-11-01',
        '2026-11-02',
        '2026-11-03',
        '2026-11-04',
        '2026-11-05',
        '2026-11-06',
        '2026-11-07',
        '2026-11-08',
        '2026-11-09',
        '2026-11-10',
      ],
    })
  })

  it('uses seven days ending at an explicit end day when the start is omitted', () => {
    expect(resolveReportRange({ to: '2026-11-10' }, localNow)).toMatchObject({
      startDay: '2026-11-04',
      endDay: '2026-11-10',
    })
  })

  it('ends today when only a start day is provided', () => {
    expect(resolveReportRange({ from: '2026-11-28' }, localNow)).toMatchObject({
      startDay: '2026-11-28',
      endDay: '2026-11-30',
    })
  })

  it('clamps a future end day to today', () => {
    expect(resolveReportRange({ from: '2026-11-28', to: '2026-12-05' }, localNow)).toMatchObject({
      startDay: '2026-11-28',
      endDay: '2026-11-30',
    })
  })

  it('accepts exactly the ninety-day maximum', () => {
    const range = resolveReportRange({ from: '2026-09-02', to: '2026-11-30' }, localNow)

    expect(range.days).toHaveLength(90)
  })

  it.each([
    ['2026-02-30', '2026-03-01'],
    ['2026-1-01', '2026-03-01'],
    ['not-a-day', '2026-03-01'],
  ])('rejects invalid day keys (%s)', (from, to) => {
    expect(() => resolveReportRange({ from, to }, localNow)).toThrow(ReportRangeError)
  })

  it('rejects a start day after the end day', () => {
    expect(() => resolveReportRange({ from: '2026-12-01', to: '2026-11-30' }, localNow)).toThrow(
      ReportRangeError,
    )
  })

  it('rejects ranges longer than ninety days', () => {
    expect(() => resolveReportRange({ from: '2026-09-01', to: '2026-11-30' }, localNow)).toThrow(
      ReportRangeError,
    )
  })
})
