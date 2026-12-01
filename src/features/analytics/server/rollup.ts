import type {
  AnalyticsDailyAggregate,
  AnalyticsEventFact,
  AnalyticsStore,
  AnonymousDailyAggregate,
  AnonymousEventFact,
} from '../types'
import { ANALYTICS_RETENTION_DAYS } from '../types'
import {
  addCasablancaDays,
  casablancaDayBounds,
  casablancaDayKey,
} from './timezone'

const VIEW_EVENT_TYPES = new Set<AnalyticsEventFact['eventType']>([
  'ad_view',
  'article_view',
])

type AggregateGroup = {
  row: AnalyticsDailyAggregate
  visitors: Set<string>
}

function compareText(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

type AggregateFact = Pick<
  AnalyticsEventFact,
  'entityType' | 'entityId' | 'eventType' | 'locale' | 'slot'
>

function groupKey(event: AggregateFact, slot: string): string {
  return [event.entityType, event.entityId, event.eventType, event.locale, slot].join('\u0000')
}

/**
 * Rebuilds one local day of aggregates from raw events. The output is sorted so
 * repeated runs produce the same rows and identical upserts.
 */
export function aggregateEventsForDay(
  day: string,
  events: readonly AnalyticsEventFact[],
): AnalyticsDailyAggregate[] {
  const groups = new Map<string, AggregateGroup>()

  for (const event of events) {
    const slot = event.slot ?? ''
    const key = groupKey(event, slot)
    let group = groups.get(key)

    if (!group) {
      group = {
        row: {
          day,
          entityType: event.entityType,
          entityId: event.entityId,
          eventType: event.eventType,
          locale: event.locale,
          slot,
          views: 0,
          clicks: 0,
          uniqueVisitors: 0,
        },
        visitors: new Set<string>(),
      }
      groups.set(key, group)
    }

    if (VIEW_EVENT_TYPES.has(event.eventType)) group.row.views += 1
    if (event.eventType === 'ad_click') group.row.clicks += 1
    group.visitors.add(event.visitorHash)
  }

  return [...groups.values()]
    .map(({ row, visitors }) => ({ ...row, uniqueVisitors: visitors.size }))
    .sort(
      (left, right) =>
        compareText(left.entityType, right.entityType) ||
        compareText(left.entityId, right.entityId) ||
        compareText(left.eventType, right.eventType) ||
        compareText(left.locale, right.locale) ||
        compareText(left.slot, right.slot),
    )
}

/**
 * Rebuilds one local day of anonymous aggregates. No visitor set is kept, so
 * the output cannot produce a unique-visitor count.
 */
export function aggregateAnonymousEventsForDay(
  day: string,
  events: readonly AnonymousEventFact[],
): AnonymousDailyAggregate[] {
  const groups = new Map<string, AnonymousDailyAggregate>()

  for (const event of events) {
    const slot = event.slot ?? ''
    const key = groupKey(event, slot)
    let row = groups.get(key)

    if (!row) {
      row = {
        day,
        entityType: event.entityType,
        entityId: event.entityId,
        eventType: event.eventType,
        locale: event.locale,
        slot,
        views: 0,
        clicks: 0,
      }
      groups.set(key, row)
    }

    if (VIEW_EVENT_TYPES.has(event.eventType)) row.views += 1
    if (event.eventType === 'ad_click') row.clicks += 1
  }

  return [...groups.values()].sort(
    (left, right) =>
      compareText(left.entityType, right.entityType) ||
      compareText(left.entityId, right.entityId) ||
      compareText(left.eventType, right.eventType) ||
      compareText(left.locale, right.locale) ||
      compareText(left.slot, right.slot),
  )
}

export type RollupDayResult = {
  day: string
  events: number
  rows: number
  anonymousEvents: number
  anonymousRows: number
}

/**
 * Recomputes an entire local day from raw events. Writing replaces existing
 * aggregate values, so late or repeated runs stay idempotent. The marker is
 * written only after aggregates are stored, which is what makes a day safe to
 * prune.
 */
export async function rollupDay(
  store: AnalyticsStore,
  day: string,
): Promise<RollupDayResult> {
  const bounds = casablancaDayBounds(day)
  const events = await store.readEventsForDay({
    startUtc: bounds.startUtc,
    endUtc: bounds.endUtc,
  })
  const anonymousEvents = await store.readAnonymousEventsForDay({
    startUtc: bounds.startUtc,
    endUtc: bounds.endUtc,
  })
  const rows = aggregateEventsForDay(day, events)
  const anonymousRows = aggregateAnonymousEventsForDay(day, anonymousEvents)

  await store.writeDailyAggregates(rows)
  await store.writeAnonymousDailyAggregates(anonymousRows)
  await store.markRollupDay(day)

  return {
    day,
    events: events.length,
    rows: rows.length,
    anonymousEvents: anonymousEvents.length,
    anonymousRows: anonymousRows.length,
  }
}

export type AnalyticsRollupResult = {
  days: RollupDayResult[]
  /** Raw events before this local day were eligible for deletion. */
  retentionCutoffDay: string
  /** Number of raw event rows deleted by this run. */
  pruned: number
}

/**
 * Recomputes yesterday and today so the current local day is always fresh and
 * a run that lands just after local midnight also finalizes the previous day.
 * After both days are marked, raw events older than the retention window are
 * deleted. The store only deletes days that already have a rollup marker.
 */
export async function runAnalyticsRollup({
  store,
  now,
}: {
  store: AnalyticsStore
  now: Date
}): Promise<AnalyticsRollupResult> {
  const today = casablancaDayKey(now)
  const yesterday = addCasablancaDays(today, -1)
  const days: RollupDayResult[] = []

  for (const day of [yesterday, today]) {
    days.push(await rollupDay(store, day))
  }

  const retentionCutoffDay = addCasablancaDays(today, -ANALYTICS_RETENTION_DAYS)
  const pruned = await store.pruneEventsBeforeDay({ cutoffDay: retentionCutoffDay })
  const anonymousPruned = await store.pruneAnonymousEventsBeforeDay({
    cutoffDay: retentionCutoffDay,
  })

  return { days, retentionCutoffDay, pruned: pruned + anonymousPruned }
}
