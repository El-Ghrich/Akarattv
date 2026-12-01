import { beforeEach, describe, expect, it, vi } from 'vitest'

const { runAnalyticsRollup } = vi.hoisted(() => ({
  runAnalyticsRollup: vi.fn(),
}))

vi.mock('@/features/analytics/server/rollup', () => ({ runAnalyticsRollup }))
vi.mock('@/features/analytics/server/store', () => ({
  analyticsStore: { name: 'analytics-store' },
}))

import { POST } from '@/app/api/analytics/maintenance/route'

const scheduleRequest = (scheduledAt = '2026-11-30T12:00:00.000Z') =>
  new Request('https://example.com/api/analytics/maintenance', {
    method: 'POST',
    headers: {
      'ce-specversion': '1.0',
      'ce-type': 'com.vercel.schedule.v1beta',
      'ce-source': 'vercel/schedules',
      'ce-id': 'exec_123',
      'ce-vssscheduleid': 'sched_123',
      'ce-vssschedulename': 'analytics-maintenance',
      'ce-vssnamespace': 'production',
      'ce-vssscheduledat': scheduledAt,
      'ce-vssschedulesource': 'static',
      'ce-vssexpression': '*/15 * * * *',
    },
  })

beforeEach(() => {
  vi.clearAllMocks()
  runAnalyticsRollup.mockResolvedValue({ days: [] })
})

describe('POST /api/analytics/maintenance', () => {
  it('rejects requests that are not schedule dispatches', async () => {
    const response = await POST(
      new Request('https://example.com/api/analytics/maintenance', { method: 'POST' }),
    )

    expect(response.status).toBe(400)
    expect(runAnalyticsRollup).not.toHaveBeenCalled()
  })

  it('runs the rollup for the scheduled instant without an auth header', async () => {
    const response = await POST(scheduleRequest('2026-11-30T12:15:00.000Z'))

    expect(response.status).toBe(200)
    expect(runAnalyticsRollup).toHaveBeenCalledWith({
      store: { name: 'analytics-store' },
      now: new Date('2026-11-30T12:15:00.000Z'),
    })
  })
})
