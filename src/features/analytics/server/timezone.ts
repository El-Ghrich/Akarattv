import type { AnalyticsDay } from '../types'

export const ANALYTICS_TIME_ZONE = 'Africa/Casablanca'

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ANALYTICS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const dateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ANALYTICS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

type CalendarParts = {
  year: number
  month: number
  day: number
}

type DateTimeParts = CalendarParts & {
  hour: number
  minute: number
  second: number
}

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  const value = parts.find((part) => part.type === type)?.value

  if (value === undefined) {
    throw new Error(`Africa/Casablanca formatter did not return ${type}.`)
  }

  return Number(value)
}

function calendarPartsInCasablanca(date: Date): CalendarParts {
  const parts = dayFormatter.formatToParts(date)

  return {
    year: readPart(parts, 'year'),
    month: readPart(parts, 'month'),
    day: readPart(parts, 'day'),
  }
}

function dateTimePartsInCasablanca(date: Date): DateTimeParts {
  const parts = dateTimeFormatter.formatToParts(date)

  return {
    year: readPart(parts, 'year'),
    month: readPart(parts, 'month'),
    day: readPart(parts, 'day'),
    hour: readPart(parts, 'hour'),
    minute: readPart(parts, 'minute'),
    second: readPart(parts, 'second'),
  }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function dayKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad(month)}-${pad(day)}`
}

function parseDayKey(value: string): CalendarParts {
  const match = DAY_KEY.exec(value)

  if (!match) {
    throw new Error('Analytics day must be a YYYY-MM-DD string.')
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error('Analytics day must be a valid YYYY-MM-DD calendar date.')
  }

  return { year, month, day }
}

/**
 * Milliseconds east of UTC at a specific instant. Morocco changes offset during
 * Ramadan, so this is read from the IANA database instead of hardcoded.
 */
function offsetMsAt(date: Date): number {
  const parts = dateTimePartsInCasablanca(date)
  const wallClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  const wholeSecondUtc = Math.floor(date.getTime() / 1000) * 1000

  return wallClockAsUtc - wholeSecondUtc
}

function localMidnightUtc(day: string): Date {
  const { year, month, day: dayOfMonth } = parseDayKey(day)
  const nominalUtc = Date.UTC(year, month - 1, dayOfMonth)
  let candidate = nominalUtc

  // Two passes converge even if the offset changes near local midnight.
  for (let pass = 0; pass < 2; pass += 1) {
    candidate = nominalUtc - offsetMsAt(new Date(candidate))
  }

  return new Date(candidate)
}

/** The Africa/Casablanca calendar day containing the given instant. */
export function casablancaDayKey(date: Date): string {
  const { year, month, day } = calendarPartsInCasablanca(date)

  return dayKey(year, month, day)
}

/** Calendar-day arithmetic on a local YYYY-MM-DD key. */
export function addCasablancaDays(day: string, delta: number): string {
  const { year, month, day: dayOfMonth } = parseDayKey(day)
  const shifted = new Date(Date.UTC(year, month - 1, dayOfMonth + delta))

  return dayKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate())
}

/** Half-open UTC bounds for one local day, including 23- and 25-hour days. */
export function casablancaDayBounds(day: string): AnalyticsDay {
  return {
    day,
    startUtc: localMidnightUtc(day),
    endUtc: localMidnightUtc(addCasablancaDays(day, 1)),
  }
}

/** The local day and its UTC window for an instant such as a scheduled run. */
export function casablancaDayFor(date: Date): AnalyticsDay {
  return casablancaDayBounds(casablancaDayKey(date))
}
