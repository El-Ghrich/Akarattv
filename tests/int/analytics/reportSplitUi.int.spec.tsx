import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { loadAdsReportData } = vi.hoisted(() => ({ loadAdsReportData: vi.fn() }))

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/features/analytics/server/reportData', () => ({ loadAdsReportData }))

import { AdsReportView } from '@/features/analytics/components/AdsReport'
import {
  formatSplitCount,
  reportCopy,
} from '@/features/analytics/components/AdsReport/copy'
import type {
  AdPerformance,
  AdvertiserPerformance,
} from '@/features/analytics/lib/reporting'

const ad: AdPerformance = {
  adId: '1',
  adName: 'Ad One',
  advertiserId: '10',
  advertiserName: 'Acme',
  status: 'active',
  slot: 'sidebar',
  views: 17,
  clicks: 3,
  ctrPercent: 17.65,
  consentedViews: 12,
  anonymousViews: 5,
  consentedClicks: 2,
  anonymousClicks: 1,
  slots: [],
  series: [{ day: '2026-11-30', views: 17, clicks: 3 }],
}

const advertiser: AdvertiserPerformance = {
  advertiserId: '10',
  advertiserName: 'Acme',
  views: 17,
  clicks: 3,
  ctrPercent: 17.65,
  consentedViews: 12,
  anonymousViews: 5,
  consentedClicks: 2,
  anonymousClicks: 1,
  slots: [],
  series: [{ day: '2026-11-30', views: 17, clicks: 3 }],
  ads: [ad],
}

const renderReport = async (view: 'ads' | 'advertisers' = 'ads') => {
  const element = await AdsReportView({
    i18n: { language: 'en' },
    payload: {} as never,
    searchParams: { from: '2026-11-30', to: '2026-11-30', view },
    user: { roles: 'admin' } as never,
  } as never)

  return renderToStaticMarkup(element)
}

beforeEach(() => {
  vi.clearAllMocks()
  loadAdsReportData.mockResolvedValue({
    ads: [ad],
    advertisers: [advertiser],
    advertiserOptions: [{ id: '10', name: 'Acme' }],
  })
})

describe('advertising report stream split', () => {
  it('labels combined totals with their consented and anonymous parts', () => {
    expect(formatSplitCount(reportCopy('en'), '12', '5')).toBe('12 consented · 5 anonymous')
  })

  it('shows combined headline numbers beside the explicit split', async () => {
    const markup = await renderReport('ads')

    expect(markup).toContain(reportCopy('en').splitNote)
    expect(markup).toContain('>17</strong>')
    expect(markup).toContain('12 consented · 5 anonymous')
    expect(markup).toContain('2 consented · 1 anonymous')
  })

  it('exposes the split on advertiser totals as well as ad rows', async () => {
    const markup = await renderReport('advertisers')

    expect(markup).toContain('>Acme</summary>')
    expect(markup).toContain('12 consented · 5 anonymous')
    expect(markup).toContain('2 consented · 1 anonymous')
  })
})
