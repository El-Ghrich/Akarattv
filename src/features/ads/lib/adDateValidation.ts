export type AdDateValue = Date | string | null | undefined

type AdDateRange = {
  endDate?: AdDateValue
  startDate?: AdDateValue
}

const toDate = (value: AdDateValue): Date | null => {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value

  const parsed = new Date(value)

  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** An ad can only run for a non-zero period. */
export function validateAdDates({ endDate, startDate }: AdDateRange): true | string {
  const start = toDate(startDate)
  if (!start) return 'Enter a valid start date.'

  const end = toDate(endDate)
  if (!end) return 'Enter a valid end date.'

  if (end <= start) return 'End date must be after start date.'

  return true
}
