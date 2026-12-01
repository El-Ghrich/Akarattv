import type { AnalyticsDailyAggregate, AnalyticsSource } from '../types'

export const UNKNOWN_ADVERTISER_NAME = 'Unknown advertiser'

export type DailyPoint = {
  day: string
  views: number
  clicks: number
}

/** Combined counts stay in `views`/`clicks`; the source split is explicit. */
export type StreamSplit = {
  consentedViews: number
  anonymousViews: number
  consentedClicks: number
  anonymousClicks: number
}

export type SlotPerformance = StreamSplit & {
  slot: string
  views: number
  clicks: number
  ctrPercent: number
}

/** The Payload fields the report needs; no analytics data is written back. */
export type AdDocumentInfo = {
  adId: string
  adName: string
  advertiserId: string | null
  advertiserName: string | null
  status: string
  slot: string | null
  startDate: string | null
  endDate: string | null
}

export type AdPerformance = StreamSplit & {
  adId: string
  adName: string
  advertiserId: string | null
  advertiserName: string
  status: string
  slot: string | null
  views: number
  clicks: number
  ctrPercent: number
  slots: SlotPerformance[]
  series: DailyPoint[]
}

export type AdvertiserPerformance = StreamSplit & {
  advertiserId: string | null
  advertiserName: string
  views: number
  clicks: number
  ctrPercent: number
  slots: SlotPerformance[]
  series: DailyPoint[]
  ads: AdPerformance[]
}

export type CsvPeriod = {
  startDay: string
  endDay: string
}

type MutableCounts = StreamSplit & { views: number; clicks: number }

type MutableTotals = {
  views: number
  clicks: number
  consentedViews: number
  anonymousViews: number
  consentedClicks: number
  anonymousClicks: number
  slots: Map<string, MutableCounts>
  series: Map<string, { views: number; clicks: number }>
}

export type ReportRow = AnalyticsDailyAggregate & { source?: AnalyticsSource }

const VIEW_EVENT_TYPES = new Set<AnalyticsDailyAggregate['eventType']>(['ad_view'])
const CLICK_EVENT_TYPES = new Set<AnalyticsDailyAggregate['eventType']>(['ad_click'])

export function ctrPercent(views: number, clicks: number): number {
  if (!Number.isFinite(views) || views <= 0) return 0

  return (clicks / views) * 100
}

export function formatCtrPercent(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(2)}%`
}

function emptyCounts(): MutableCounts {
  return {
    views: 0,
    clicks: 0,
    consentedViews: 0,
    anonymousViews: 0,
    consentedClicks: 0,
    anonymousClicks: 0,
  }
}

function emptyTotals(): MutableTotals {
  return { ...emptyCounts(), slots: new Map(), series: new Map() }
}

function addPoint(totals: MutableTotals, row: ReportRow): void {
  const views = VIEW_EVENT_TYPES.has(row.eventType) ? row.views : 0
  const clicks = CLICK_EVENT_TYPES.has(row.eventType) ? row.clicks : 0

  if (views === 0 && clicks === 0) return

  const anonymous = row.source === 'anonymous'
  const split = {
    consentedViews: anonymous ? 0 : views,
    anonymousViews: anonymous ? views : 0,
    consentedClicks: anonymous ? 0 : clicks,
    anonymousClicks: anonymous ? clicks : 0,
  }

  totals.views += views
  totals.clicks += clicks
  totals.consentedViews += split.consentedViews
  totals.anonymousViews += split.anonymousViews
  totals.consentedClicks += split.consentedClicks
  totals.anonymousClicks += split.anonymousClicks

  const slot = totals.slots.get(row.slot) ?? emptyCounts()
  slot.views += views
  slot.clicks += clicks
  slot.consentedViews += split.consentedViews
  slot.anonymousViews += split.anonymousViews
  slot.consentedClicks += split.consentedClicks
  slot.anonymousClicks += split.anonymousClicks
  totals.slots.set(row.slot, slot)

  const point = totals.series.get(row.day) ?? { views: 0, clicks: 0 }
  point.views += views
  point.clicks += clicks
  totals.series.set(row.day, point)
}

function groupRows(rows: readonly ReportRow[]): Map<string, MutableTotals> {
  const grouped = new Map<string, MutableTotals>()

  for (const row of rows) {
    if (row.entityType !== 'ad') continue

    const totals = grouped.get(row.entityId) ?? emptyTotals()
    addPoint(totals, row)
    grouped.set(row.entityId, totals)
  }

  return grouped
}

function toSlots(totals: MutableTotals): SlotPerformance[] {
  return [...totals.slots.entries()]
    .map(([slot, value]) => ({
      slot,
      views: value.views,
      clicks: value.clicks,
      ctrPercent: ctrPercent(value.views, value.clicks),
      consentedViews: value.consentedViews,
      anonymousViews: value.anonymousViews,
      consentedClicks: value.consentedClicks,
      anonymousClicks: value.anonymousClicks,
    }))
    .sort((left, right) => right.views - left.views || left.slot.localeCompare(right.slot))
}

function toSeries(totals: MutableTotals, days: readonly string[]): DailyPoint[] {
  return days.map((day) => {
    const point = totals.series.get(day) ?? { views: 0, clicks: 0 }

    return { day, views: point.views, clicks: point.clicks }
  })
}

/**
 * Builds one row per ad. Ads without any aggregate rows are kept with zeros so
 * the report still shows that an ad delivered nothing in the selected period.
 * Rows whose ad document was deleted are kept with a clear placeholder so the
 * advertiser history does not silently shrink.
 */
export function summarizeAdPerformance(
  rows: readonly ReportRow[],
  ads: readonly AdDocumentInfo[],
  days: readonly string[],
): AdPerformance[] {
  const grouped = groupRows(rows)
  const documents = new Map(ads.map((ad) => [ad.adId, ad]))
  const ids = new Set<string>([...documents.keys(), ...grouped.keys()])

  return [...ids]
    .map((adId) => {
      const document = documents.get(adId)
      const totals = grouped.get(adId) ?? emptyTotals()
      const series = toSeries(totals, days)

      return {
        adId,
        adName: document?.adName ?? `Ad #${adId} (deleted)`,
        advertiserId: document?.advertiserId ?? null,
        advertiserName: document?.advertiserName ?? UNKNOWN_ADVERTISER_NAME,
        status: document?.status ?? 'deleted',
        slot: document?.slot ?? null,
        views: totals.views,
        clicks: totals.clicks,
        ctrPercent: ctrPercent(totals.views, totals.clicks),
        consentedViews: totals.consentedViews,
        anonymousViews: totals.anonymousViews,
        consentedClicks: totals.consentedClicks,
        anonymousClicks: totals.anonymousClicks,
        slots: toSlots(totals),
        series,
      }
    })
    .sort(
      (left, right) =>
        right.views - left.views ||
        right.clicks - left.clicks ||
        left.adName.localeCompare(right.adName),
    )
}

export function mergePerformanceSeries(ads: readonly AdPerformance[]): DailyPoint[] {
  const byDay = new Map<string, DailyPoint>()

  for (const ad of ads) {
    for (const point of ad.series) {
      const current = byDay.get(point.day) ?? { day: point.day, views: 0, clicks: 0 }
      current.views += point.views
      current.clicks += point.clicks
      byDay.set(point.day, current)
    }
  }

  return [...byDay.values()]
}

function mergeSlots(ads: readonly AdPerformance[]): SlotPerformance[] {
  const bySlot = new Map<string, MutableCounts>()

  for (const ad of ads) {
    for (const slot of ad.slots) {
      const current = bySlot.get(slot.slot) ?? emptyCounts()
      current.views += slot.views
      current.clicks += slot.clicks
      current.consentedViews += slot.consentedViews
      current.anonymousViews += slot.anonymousViews
      current.consentedClicks += slot.consentedClicks
      current.anonymousClicks += slot.anonymousClicks
      bySlot.set(slot.slot, current)
    }
  }

  return [...bySlot.entries()]
    .map(([slot, value]) => ({
      slot,
      views: value.views,
      clicks: value.clicks,
      ctrPercent: ctrPercent(value.views, value.clicks),
      consentedViews: value.consentedViews,
      anonymousViews: value.anonymousViews,
      consentedClicks: value.consentedClicks,
      anonymousClicks: value.anonymousClicks,
    }))
    .sort((left, right) => right.views - left.views || left.slot.localeCompare(right.slot))
}

/** Groups the per-ad rows by advertiser, including the unknown/deleted bucket. */
export function summarizeAdvertiserPerformance(
  ads: readonly AdPerformance[],
): AdvertiserPerformance[] {
  const grouped = new Map<string, AdPerformance[]>()

  for (const ad of ads) {
    const key = ad.advertiserId ?? '__unknown__'
    const list = grouped.get(key) ?? []
    list.push(ad)
    grouped.set(key, list)
  }

  return [...grouped.entries()]
    .map(([key, advertiserAds]) => {
      const first = advertiserAds[0]
      const advertiserId = key === '__unknown__' ? null : key
      const advertiserName =
        advertiserId === null
          ? UNKNOWN_ADVERTISER_NAME
          : (first?.advertiserName ?? `Advertiser #${advertiserId}`)
      const views = advertiserAds.reduce((sum, ad) => sum + ad.views, 0)
      const clicks = advertiserAds.reduce((sum, ad) => sum + ad.clicks, 0)
      const consentedViews = advertiserAds.reduce((sum, ad) => sum + ad.consentedViews, 0)
      const anonymousViews = advertiserAds.reduce((sum, ad) => sum + ad.anonymousViews, 0)
      const consentedClicks = advertiserAds.reduce((sum, ad) => sum + ad.consentedClicks, 0)
      const anonymousClicks = advertiserAds.reduce((sum, ad) => sum + ad.anonymousClicks, 0)

      return {
        advertiserId,
        advertiserName,
        views,
        clicks,
        ctrPercent: ctrPercent(views, clicks),
        consentedViews,
        anonymousViews,
        consentedClicks,
        anonymousClicks,
        slots: mergeSlots(advertiserAds),
        series: mergePerformanceSeries(advertiserAds),
        ads: [...advertiserAds].sort(
          (left, right) =>
            right.views - left.views ||
            right.clicks - left.clicks ||
            left.adName.localeCompare(right.adName),
        ),
      }
    })
    .sort(
      (left, right) =>
        right.views - left.views ||
        right.clicks - left.clicks ||
        left.advertiserName.localeCompare(right.advertiserName),
    )
}

function csvText(value: string): string {
  // Leading =, +, - and @ are interpreted as formulas by spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value

  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

function periodLabel(period: CsvPeriod): string {
  return `${period.startDay} to ${period.endDay}`
}

const splitValues = (split: StreamSplit): string[] => [
  String(split.consentedViews),
  String(split.anonymousViews),
  String(split.consentedClicks),
  String(split.anonymousClicks),
]

/**
 * Client-facing CSV. One row per ad and slot, with an advertiser total at the
 * end. The UTF-8 BOM keeps Arabic and French names readable when Excel opens
 * the file, and CRLF is the spreadsheet-safe line ending.
 */
export function buildAdvertiserCsv(input: {
  advertiserName: string
  period: CsvPeriod
  ads: readonly AdPerformance[]
}): string {
  const { advertiserName, period, ads } = input
  const periodValue = periodLabel(period)
  const lines: string[] = [
    'Advertiser,Ad,Slot,Period,Views,Clicks,CTR,Views consented,Views anonymous,Clicks consented,Clicks anonymous',
  ]
  const advertiser = csvText(advertiserName)

  for (const ad of ads) {
    const entries =
      ad.slots.length > 0
        ? ad.slots
        : [
            {
              slot: ad.slot ?? '',
              views: 0,
              clicks: 0,
              ctrPercent: 0,
              consentedViews: 0,
              anonymousViews: 0,
              consentedClicks: 0,
              anonymousClicks: 0,
            },
          ]

    for (const slot of entries) {
      lines.push(
        [
          advertiser,
          csvText(ad.adName),
          csvText(slot.slot),
          periodValue,
          String(slot.views),
          String(slot.clicks),
          formatCtrPercent(slot.ctrPercent),
          ...splitValues(slot),
        ].join(','),
      )
    }
  }

  const views = ads.reduce((sum, ad) => sum + ad.views, 0)
  const clicks = ads.reduce((sum, ad) => sum + ad.clicks, 0)
  const totalSplit = ads.reduce<StreamSplit>(
    (sum, ad) => ({
      consentedViews: sum.consentedViews + ad.consentedViews,
      anonymousViews: sum.anonymousViews + ad.anonymousViews,
      consentedClicks: sum.consentedClicks + ad.consentedClicks,
      anonymousClicks: sum.anonymousClicks + ad.anonymousClicks,
    }),
    {
      consentedViews: 0,
      anonymousViews: 0,
      consentedClicks: 0,
      anonymousClicks: 0,
    },
  )

  lines.push(
    [
      advertiser,
      'TOTAL',
      '',
      periodValue,
      String(views),
      String(clicks),
      formatCtrPercent(ctrPercent(views, clicks)),
      ...splitValues(totalSplit),
    ].join(','),
  )

  return `\uFEFF${lines.join('\r\n')}\r\n`
}
