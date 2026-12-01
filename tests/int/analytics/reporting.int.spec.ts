import { describe, expect, it } from 'vitest'

import {
  UNKNOWN_ADVERTISER_NAME,
  buildAdvertiserCsv,
  summarizeAdPerformance,
  summarizeAdvertiserPerformance,
  type AdDocumentInfo,
} from '@/features/analytics/lib/reporting'
import type { AnalyticsDailyAggregate } from '@/features/analytics/types'

const days = ['2026-11-29', '2026-11-30', '2026-12-01']

const row = (
  overrides: Partial<AnalyticsDailyAggregate> = {},
): AnalyticsDailyAggregate => ({
  day: '2026-11-29',
  entityType: 'ad',
  entityId: '1',
  eventType: 'ad_view',
  locale: 'fr',
  slot: 'sidebar',
  views: 0,
  clicks: 0,
  uniqueVisitors: 0,
  ...overrides,
})

const ad = (overrides: Partial<AdDocumentInfo> = {}): AdDocumentInfo => ({
  adId: '1',
  adName: 'Ad One',
  advertiserId: '10',
  advertiserName: 'Acme',
  status: 'active',
  slot: 'sidebar',
  startDate: '2026-11-01T00:00:00.000Z',
  endDate: '2026-12-20T00:00:00.000Z',
  ...overrides,
})

const rows: AnalyticsDailyAggregate[] = [
  row({ day: '2026-11-29', eventType: 'ad_view', views: 10 }),
  row({ day: '2026-11-29', eventType: 'ad_click', clicks: 2 }),
  row({ day: '2026-11-30', eventType: 'ad_view', views: 5 }),
  row({ day: '2026-11-30', eventType: 'ad_click', clicks: 1 }),
  row({ entityId: '2', eventType: 'article_view', views: 999 }),
  row({ entityId: '3', eventType: 'ad_view', views: 20, slot: 'top-banner' }),
  row({ entityId: '99', eventType: 'ad_view', views: 3 }),
]

const adOneRows = rows.filter((entry) => entry.entityId === '1')

const ads: AdDocumentInfo[] = [
  ad(),
  ad({ adId: '2', adName: 'Ad Two', slot: 'article-end' }),
  ad({
    adId: '3',
    adName: 'Ad Three',
    advertiserId: '20',
    advertiserName: 'Beta',
    slot: 'top-banner',
  }),
]

describe('summarizeAdPerformance', () => {
  it('sums views and clicks by event type and calculates CTR', () => {
    const [top] = summarizeAdPerformance(adOneRows, [ad()], days)

    expect(top).toMatchObject({
      adId: '1',
      views: 15,
      clicks: 3,
      ctrPercent: 20,
    })
  })

  it('ignores unrelated event types and groups metrics by slot', () => {
    const [summary] = summarizeAdPerformance(adOneRows, [ad()], days)

    expect(summary?.slots).toEqual([
      {
        slot: 'sidebar',
        views: 15,
        clicks: 3,
        ctrPercent: 20,
        consentedViews: 15,
        anonymousViews: 0,
        consentedClicks: 3,
        anonymousClicks: 0,
      },
    ])
  })

  it('fills every requested day, including empty days, in the chart series', () => {
    const [summary] = summarizeAdPerformance(adOneRows, [ad()], days)

    expect(summary?.series).toEqual([
      { day: '2026-11-29', views: 10, clicks: 2 },
      { day: '2026-11-30', views: 5, clicks: 1 },
      { day: '2026-12-01', views: 0, clicks: 0 },
    ])
  })

  it('includes ads with no rows and sorts by views then name', () => {
    const result = summarizeAdPerformance(rows, ads, days)

    expect(result.map((entry) => [entry.adId, entry.views])).toEqual([
      ['3', 20],
      ['1', 15],
      ['99', 3],
      ['2', 0],
    ])
  })

  it('keeps rows for deleted ads so historical totals stay complete', () => {
    const result = summarizeAdPerformance(rows, ads, days)
    const deleted = result.find((entry) => entry.adId === '99')

    expect(deleted).toMatchObject({
      adName: 'Ad #99 (deleted)',
      advertiserId: null,
      advertiserName: UNKNOWN_ADVERTISER_NAME,
      views: 3,
      clicks: 0,
      status: 'deleted',
    })
  })

  it('does not divide by zero when an ad has no views', () => {
    const [summary] = summarizeAdPerformance([], [ad()], days)

    expect(summary).toMatchObject({ views: 0, clicks: 0, ctrPercent: 0 })
    expect(summary?.series).toEqual([
      { day: '2026-11-29', views: 0, clicks: 0 },
      { day: '2026-11-30', views: 0, clicks: 0 },
      { day: '2026-12-01', views: 0, clicks: 0 },
    ])
    expect(summary?.slots).toEqual([])
  })
})

describe('summarizeAdvertiserPerformance', () => {
  it('groups ads by advertiser and keeps zero-view ads in the group', () => {
    const advertisers = summarizeAdvertiserPerformance(summarizeAdPerformance(rows, ads, days))

    expect(advertisers.map((entry) => [entry.advertiserName, entry.views, entry.clicks])).toEqual([
      ['Beta', 20, 0],
      ['Acme', 15, 3],
      [UNKNOWN_ADVERTISER_NAME, 3, 0],
    ])
    expect(advertisers[1]?.ads.map((entry) => entry.adId)).toEqual(['1', '2'])
  })

  it('merges slot totals across the advertiser ads', () => {
    const advertisers = summarizeAdvertiserPerformance(summarizeAdPerformance(rows, ads, days))

    expect(advertisers.find((entry) => entry.advertiserName === 'Acme')?.slots).toEqual([
      {
        slot: 'sidebar',
        views: 15,
        clicks: 3,
        ctrPercent: 20,
        consentedViews: 15,
        anonymousViews: 0,
        consentedClicks: 3,
        anonymousClicks: 0,
      },
    ])
  })
})

describe('buildAdvertiserCsv', () => {
  const period = { startDay: '2026-11-29', endDay: '2026-12-01' }
  const performance = summarizeAdPerformance(
    rows.filter((entry) => entry.entityId === '1'),
    [ad()],
    days,
  )

  it('writes a UTF-8 BOM, CRLF rows, percentages and a totals row', () => {
    const csv = buildAdvertiserCsv({ advertiserName: 'Acme', period, ads: performance })

    expect(
      csv.startsWith(
        '\uFEFFAdvertiser,Ad,Slot,Period,Views,Clicks,CTR,Views consented,Views anonymous,Clicks consented,Clicks anonymous\r\n',
      ),
    ).toBe(true)
    expect(csv).toContain(
      'Acme,Ad One,sidebar,2026-11-29 to 2026-12-01,15,3,20.00%,15,0,3,0\r\n',
    )
    expect(csv.trimEnd().split('\r\n').at(-1)).toBe(
      'Acme,TOTAL,,2026-11-29 to 2026-12-01,15,3,20.00%,15,0,3,0',
    )
  })

  it('quotes commas, quotes and newlines in client-facing names', () => {
    const csv = buildAdvertiserCsv({
      advertiserName: 'Acme, "North"\nAfrica',
      period,
      ads: summarizeAdPerformance([], [ad({ adName: 'Launch, "Spring"' })], days),
    })

    expect(csv).toContain('"Acme, ""North""\nAfrica"')
    expect(csv).toContain('"Launch, ""Spring"""')
  })

  it('neutralises spreadsheet formulas in text fields', () => {
    const csv = buildAdvertiserCsv({
      advertiserName: '=HYPERLINK("https://evil.example")',
      period,
      ads: summarizeAdPerformance([], [ad({ adName: '@SUM(1,2)' })], days),
    })

    expect(csv).toContain(`"'=HYPERLINK(""https://evil.example"")"`)
    expect(csv).toContain(`"'@SUM(1,2)"`)
  })

  it('still writes one row with the configured slot when an ad has no activity', () => {
    const csv = buildAdvertiserCsv({
      advertiserName: 'Acme',
      period,
      ads: summarizeAdPerformance([], [ad()], days),
    })

    expect(csv).toContain('Acme,Ad One,sidebar,2026-11-29 to 2026-12-01,0,0,0.00%,0,0,0,0')
  })
})
