import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

type Schedule = {
  function?: string
  jitter?: number
  path?: string
  schedule: string
  timezone?: string
}

type VercelConfig = {
  crons?: Array<{ path: string; schedule: string }>
  functions?: Record<string, { experimentalTriggers?: Array<{ type: string }> }>
  schedules?: Record<string, Schedule>
}

const config = JSON.parse(
  await readFile(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
) as VercelConfig

const SCHEDULE_NAME = 'analytics-maintenance'
const SOURCE_FILE = 'src/app/api/analytics/maintenance/route.ts'

describe('analytics Vercel schedule', () => {
  it('uses Schedules Beta with a private function target', () => {
    const schedule = config.schedules?.[SCHEDULE_NAME]

    expect(schedule).toEqual({
      schedule: '*/15 * * * *',
      timezone: 'Africa/Casablanca',
      function: 'api/analytics/maintenance',
    })
    expect(config.functions?.[SOURCE_FILE]?.experimentalTriggers).toEqual([
      { type: 'schedule/v1beta' },
    ])
  })

  it('does not add the analytics job to legacy crons', () => {
    const analyticsCron = config.crons?.find((cron) =>
      cron.path.includes('/api/analytics/maintenance'),
    )

    expect(analyticsCron).toBeUndefined()
  })

  it('stays inside Hobby schedule limits', () => {
    const schedules = Object.values(config.schedules ?? {})
    const schedule = config.schedules?.[SCHEDULE_NAME]

    expect(schedules.length).toBeLessThanOrEqual(100)
    expect(schedule?.schedule).toBe('*/15 * * * *')
    expect(schedule?.timezone).toBe('Africa/Casablanca')
    expect(schedule?.jitter === undefined || schedule?.jitter === 15).toBe(true)
  })
})
