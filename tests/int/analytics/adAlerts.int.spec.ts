import { describe, expect, it } from 'vitest'

import { getAdAlerts } from '@/features/analytics/lib/adAlerts'

const now = new Date('2026-12-01T10:00:00.000Z')

const ad = (overrides: Record<string, unknown> = {}) => ({
  status: 'active',
  startDate: '2026-11-20T00:00:00.000Z',
  endDate: '2026-12-20T00:00:00.000Z',
  ...overrides,
})

describe('getAdAlerts', () => {
  it('flags an active ad ending exactly three days from now', () => {
    expect(
      getAdAlerts(ad({ endDate: '2026-12-04T10:00:00.000Z' }), { views: 10 }, now),
    ).toContain('ending-soon')
  })

  it('does not flag an ad ending more than three days from now', () => {
    expect(
      getAdAlerts(ad({ endDate: '2026-12-04T10:00:00.001Z' }), { views: 10 }, now),
    ).not.toContain('ending-soon')
  })

  it('does not flag ads that already ended or are not active', () => {
    expect(
      getAdAlerts(ad({ endDate: '2026-11-30T10:00:00.000Z' }), { views: 10 }, now),
    ).not.toContain('ending-soon')
    expect(
      getAdAlerts(ad({ status: 'paused', endDate: '2026-12-02T10:00:00.000Z' }), { views: 10 }, now),
    ).not.toContain('ending-soon')
  })

  it('flags an active ad that started before today and still has no views', () => {
    expect(getAdAlerts(ad(), { views: 0 }, now)).toContain('no-views')
  })

  it('does not flag an ad that started today, even with zero views', () => {
    expect(
      getAdAlerts(ad({ startDate: '2026-12-01T08:00:00.000Z' }), { views: 0 }, now),
    ).not.toContain('no-views')
  })

  it('does not flag an ad once it has views or is not active', () => {
    expect(getAdAlerts(ad(), { views: 1 }, now)).not.toContain('no-views')
    expect(getAdAlerts(ad({ status: 'draft' }), { views: 0 }, now)).not.toContain('no-views')
  })

  it('counts anonymous-only views as views for the no-views warning', () => {
    expect(
      getAdAlerts(
        ad(),
        { views: 1, consentedViews: 0, anonymousViews: 1, clicks: 0 },
        now,
      ),
    ).not.toContain('no-views')
  })

  it('does not flag a missing start date to avoid false alarms', () => {
    expect(getAdAlerts(ad({ startDate: null }), { views: 0 }, now)).not.toContain('no-views')
  })
})
