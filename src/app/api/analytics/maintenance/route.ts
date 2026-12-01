import { handleSchedule } from '@vercel/schedules'

import { runAnalyticsRollup } from '@/features/analytics/server/rollup'
import { analyticsStore } from '@/features/analytics/server/store'

export const dynamic = 'force-dynamic'

/**
 * Private Vercel Schedules target. Function targets are not called with an
 * Authorization or Cron header, so this route must not require CRON_SECRET.
 */
export const POST = handleSchedule(async (metadata) => {
  const result = await runAnalyticsRollup({
    store: analyticsStore,
    now: metadata.scheduledAt,
  })

  console.log(
    `[analytics/maintenance] ${result.days
      .map(({ day, events, rows }) => `${day} events=${events} rows=${rows}`)
      .join(' ')} pruned=${result.pruned} before=${result.retentionCutoffDay}`,
  )
})
