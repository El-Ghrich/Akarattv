import { getPayload } from 'payload'

import config from '@payload-config'
import { checkRole } from '@/access'
import { casablancaDayKey } from '@/features/analytics/server/timezone'
import { analyticsStore } from '@/features/analytics/server/store'
import type { AnalyticsEntityType } from '@/features/analytics/types'
import type { User } from '@/payload-types'

export const dynamic = 'force-dynamic'

const MAX_IDS = 100
const FIRST_RECORDED_DAY = '2000-01-01'

const isEntityType = (value: string): value is AnalyticsEntityType =>
  value === 'ad' || value === 'article'

/**
 * Lifetime totals for list indicators. Only rolled-up rows are read; the raw
 * event table is never involved. Signed-in admins and editors can see the
 * numbers for the collections they already manage.
 */
export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })

  if (!checkRole('admin', user as User | null) && !checkRole('editor', user as User | null)) {
    return new Response('Forbidden', { status: 403 })
  }

  const url = new URL(request.url)
  const entityType = url.searchParams.get('entityType') ?? ''

  if (!isEntityType(entityType)) {
    return new Response('Unknown entity type', { status: 400 })
  }

  const ids = [
    ...new Set(
      (url.searchParams.get('ids') ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ]

  if (ids.length === 0 || ids.length > MAX_IDS) {
    return new Response('Provide between 1 and 100 ids', { status: 400 })
  }

  const rows = await analyticsStore.readDailyAggregates({
    startDay: FIRST_RECORDED_DAY,
    endDay: casablancaDayKey(new Date()),
    entityIds: ids,
    entityType,
  })
  const totals: Record<string, { clicks: number; views: number }> = {}

  for (const id of ids) totals[id] = { clicks: 0, views: 0 }

  for (const row of rows) {
    const total = totals[row.entityId]
    if (!total) continue

    if (row.eventType.endsWith('_view')) total.views += row.views
    if (row.eventType === 'ad_click') total.clicks += row.clicks
  }

  return new Response(JSON.stringify({ totals }), {
    headers: {
      'cache-control': 'private, no-store',
      'content-type': 'application/json; charset=utf-8',
    },
  })
}
