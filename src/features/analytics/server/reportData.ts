import type { Payload } from 'payload'

import {
  summarizeAdPerformance,
  summarizeAdvertiserPerformance,
  type AdDocumentInfo,
  type AdPerformance,
  type AdvertiserPerformance,
} from '../lib/reporting'
import type { ReportRange } from '../lib/reportRange'
import { analyticsStore } from './store'

type RecordData = Record<string, unknown>

type AdvertiserRef =
  | number
  | string
  | { id?: number | string; name?: string | null }
  | null
  | undefined

type AdLike = {
  id: number | string
  internalName?: string | null
  identity?: {
    advertiser?: AdvertiserRef
    status?: string | null
    slot?: string | null
  } | null
  delivery?: {
    startDate?: string | Date | null
    endDate?: string | Date | null
  } | null
}

export type AdvertiserOption = {
  id: string
  name: string
}

export type AdsReportData = {
  ads: AdPerformance[]
  advertisers: AdvertiserPerformance[]
  advertiserOptions: AdvertiserOption[]
}

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {}

const dateString = (value: string | Date | null | undefined): string | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString()

  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * Maps a Payload ad into the small reporting shape. Advertiser depth is
 * optional: a numeric relationship still yields an id, just without a name.
 */
export function toAdDocumentInfo(doc: AdLike): AdDocumentInfo {
  const identity = asRecord(doc.identity)
  const delivery = asRecord(doc.delivery)
  const advertiser = identity.advertiser
  const advertiserRecord = asRecord(advertiser)
  const advertiserId =
    advertiser === null || advertiser === undefined
      ? null
      : typeof advertiser === 'object'
        ? (advertiserRecord.id ?? null)
        : advertiser

  return {
    adId: String(doc.id),
    adName: doc.internalName ?? `Ad #${String(doc.id)}`,
    advertiserId: advertiserId === null ? null : String(advertiserId),
    advertiserName:
      typeof advertiserRecord.name === 'string' && advertiserRecord.name.length > 0
        ? advertiserRecord.name
        : null,
    status: typeof identity.status === 'string' ? identity.status : 'unknown',
    slot: typeof identity.slot === 'string' ? identity.slot : null,
    startDate: dateString(delivery.startDate as string | Date | null | undefined),
    endDate: dateString(delivery.endDate as string | Date | null | undefined),
  }
}

function advertiserOptions(documents: readonly AdDocumentInfo[]): AdvertiserOption[] {
  const options = new Map<string, AdvertiserOption>()

  for (const document of documents) {
    if (!document.advertiserId) continue

    options.set(document.advertiserId, {
      id: document.advertiserId,
      name: document.advertiserName ?? `Advertiser #${document.advertiserId}`,
    })
  }

  return [...options.values()].sort((left, right) => left.name.localeCompare(right.name))
}

/**
 * Reads rolled-up advertising metrics for the range and joins them to the ad
 * documents used for labels. When an advertiser filter is present, rows for
 * every other ad are removed before summarising so deleted-ad placeholders
 * cannot leak into a client-facing export.
 */
export async function loadAdsReportData(
  payload: Payload,
  range: ReportRange,
  advertiserId: string | null = null,
): Promise<AdsReportData> {
  const [rows, result] = await Promise.all([
    analyticsStore.readDailyAggregates({
      startDay: range.startDay,
      endDay: range.endDay,
      entityType: 'ad',
    }),
    payload.find({
      collection: 'ads',
      depth: 1,
      locale: 'all',
      overrideAccess: true,
      pagination: false,
    }),
  ])

  const documents = result.docs.map(toAdDocumentInfo)
  const scopedDocuments = advertiserId
    ? documents.filter((document) => document.advertiserId === advertiserId)
    : documents
  const allowed = new Set(scopedDocuments.map((document) => document.adId))
  const scopedRows = advertiserId ? rows.filter((row) => allowed.has(row.entityId)) : rows
  const ads = summarizeAdPerformance(scopedRows, scopedDocuments, range.days)

  return {
    ads,
    advertisers: summarizeAdvertiserPerformance(ads),
    advertiserOptions: advertiserOptions(documents),
  }
}
