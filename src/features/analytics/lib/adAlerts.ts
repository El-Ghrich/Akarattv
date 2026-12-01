import { casablancaDayKey } from '../server/timezone'

export const AD_ENDING_SOON_DAYS = 3

const DAY_MS = 86_400_000

export type AdAlertCode = 'ending-soon' | 'no-views'

export type AdAlertFields = {
  status?: string | null
  startDate?: string | Date | null
  endDate?: string | Date | null
}

type RecordData = Record<string, unknown>

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null

  const date = value instanceof Date ? value : new Date(value)

  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Returns the list warning codes shown next to an ad. Both checks require an
 * active ad: draft and paused ads are not expected to deliver.
 */
export function getAdAlerts(
  ad: AdAlertFields,
  metrics:
    | {
        views: number
        clicks?: number
        consentedViews?: number
        anonymousViews?: number
        consentedClicks?: number
        anonymousClicks?: number
      }
    | null
    | undefined,
  now: Date,
): AdAlertCode[] {
  if (ad.status !== 'active') return []

  const alerts: AdAlertCode[] = []
  const end = toDate(ad.endDate)
  const start = toDate(ad.startDate)

  if (
    end &&
    end.getTime() >= now.getTime() &&
    end.getTime() - now.getTime() <= AD_ENDING_SOON_DAYS * DAY_MS
  ) {
    alerts.push('ending-soon')
  }

  // A campaign launched today has not had a fair chance to record a view yet.
  if (
    start &&
    casablancaDayKey(start) < casablancaDayKey(now) &&
    (metrics?.views ?? 0) === 0
  ) {
    alerts.push('no-views')
  }

  return alerts
}

/**
 * Payload list cells receive the whole document. The fields are nested groups,
 * but older saved column layouts may expose them at the top level, so both
 * shapes are accepted.
 */
export function adAlertFieldsFromRow(rowData: RecordData): AdAlertFields {
  const identity = asRecord(rowData.identity)
  const delivery = asRecord(rowData.delivery)

  return {
    status: (identity.status ?? rowData.status) as string | null | undefined,
    startDate: (delivery.startDate ?? rowData.startDate) as string | null | undefined,
    endDate: (delivery.endDate ?? rowData.endDate) as string | null | undefined,
  }
}
