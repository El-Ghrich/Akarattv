import { addCasablancaDays, casablancaDayKey } from '../server/timezone'

export const REPORT_DEFAULT_DAYS = 7
export const REPORT_MAX_DAYS = 90

export type ReportRange = {
  /** Inclusive first local day, YYYY-MM-DD in Africa/Casablanca. */
  startDay: string
  /** Inclusive last local day, YYYY-MM-DD in Africa/Casablanca. */
  endDay: string
  /** Every local day in the range, ascending. */
  days: string[]
}

export type ReportRangeReason = 'invalid' | 'order' | 'too-long'

export class ReportRangeError extends Error {
  readonly reason: ReportRangeReason

  constructor(reason: ReportRangeReason, message: string) {
    super(message)
    this.name = 'ReportRangeError'
    this.reason = reason
  }
}

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

function dayIndex(day: string): number {
  const match = DAY_KEY.exec(day)

  if (!match) throw new ReportRangeError('invalid', 'Use a YYYY-MM-DD date.')

  const year = Number(match[1])
  const month = Number(match[2])
  const dayOfMonth = Number(match[3])
  const value = Date.UTC(year, month - 1, dayOfMonth)

  if (
    Number.isNaN(value) ||
    new Date(value).toISOString().slice(0, 10) !== day
  ) {
    throw new ReportRangeError('invalid', 'Use a valid YYYY-MM-DD calendar date.')
  }

  return Math.floor(value / 86_400_000)
}

function parseDay(value: string): string {
  dayIndex(value)

  return value
}

/**
 * Resolves admin report params into inclusive Africa/Casablanca calendar days.
 * The end defaults to today, the start to the seven days ending there, and a
 * future end is clamped to today so a report can never contain empty future
 * days.
 */
export function resolveReportRange(
  input: { from?: string | null; to?: string | null },
  now: Date = new Date(),
): ReportRange {
  const today = casablancaDayKey(now)
  const requestedEnd = input.to ? parseDay(input.to) : today
  const endDay = dayIndex(requestedEnd) > dayIndex(today) ? today : requestedEnd
  const startDay = input.from
    ? parseDay(input.from)
    : addCasablancaDays(endDay, -(REPORT_DEFAULT_DAYS - 1))

  if (dayIndex(startDay) > dayIndex(endDay)) {
    throw new ReportRangeError('order', 'The start date must be on or before the end date.')
  }

  const length = dayIndex(endDay) - dayIndex(startDay) + 1

  if (length > REPORT_MAX_DAYS) {
    throw new ReportRangeError(
      'too-long',
      `Reports cover at most ${REPORT_MAX_DAYS} days at a time.`,
    )
  }

  return {
    startDay,
    endDay,
    days: Array.from({ length }, (_, offset) => addCasablancaDays(startDay, offset)),
  }
}
