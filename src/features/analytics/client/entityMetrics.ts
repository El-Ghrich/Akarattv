import type { AnalyticsEntityType } from '../types'

export type EntityMetricTotals = {
  /** Combined totals from both measurement streams. */
  views: number
  clicks: number
  consentedViews: number
  anonymousViews: number
  consentedClicks: number
  anonymousClicks: number
}

export const ENTITY_METRICS_CACHE_MS = 5 * 60_000

type Waiter = (value: EntityMetricTotals | null) => void
type MetricType = Extract<AnalyticsEntityType, 'ad' | 'article'>

const cache = new Map<string, { expiresAt: number; value: EntityMetricTotals | null }>()
const queues = new Map<MetricType, Map<string, Waiter[]>>()

let flushTimer: ReturnType<typeof setTimeout> | undefined

const cacheKey = (entityType: MetricType, entityId: string) => `${entityType}:${entityId}`

async function fetchEntityTotals(
  entityType: MetricType,
  ids: string[],
): Promise<Record<string, EntityMetricTotals>> {
  const response = await fetch(
    `/api/analytics/entity-totals?entityType=${entityType}&ids=${encodeURIComponent(ids.join(','))}`,
    { credentials: 'include' },
  )
  console.log(response)

  if (!response.ok) throw new Error(`Analytics totals request failed with ${response.status}.`)
  

  const body = (await response.json()) as { totals?: Record<string, EntityMetricTotals> }

  return body.totals ?? {}
}

async function flush(): Promise<void> {
  flushTimer = undefined

  const batch = [...queues.entries()]
  queues.clear()

  await Promise.all(
    batch.map(async ([entityType, ids]) => {
      try {
        const totals = await fetchEntityTotals(entityType, [...ids.keys()])
        const expiresAt = Date.now() + ENTITY_METRICS_CACHE_MS

        for (const [entityId, waiters] of ids) {
          const value = totals[entityId] ?? null
          cache.set(cacheKey(entityType, entityId), { expiresAt, value })
          for (const resolve of waiters) resolve(value)
        }
      } catch {
        // Keep the failure out of the cache so the next render can retry.
        for (const waiters of ids.values()) {
          for (const resolve of waiters) resolve(null)
        }
      }
    }),
  )
}

function schedule(): void {
  if (flushTimer !== undefined) return

  flushTimer = setTimeout(() => {
    void flush()
  }, 0)
}

/**
 * One request per entity type per tick, regardless of how many list cells ask
 * for metrics at the same time. Values are cached for five minutes so opening
 * the list, reducing the admin window and returning does not hammer the
 * analytics database.
 */
export function requestEntityMetric(
  entityType: MetricType,
  entityId: string,
): Promise<EntityMetricTotals | null> {
  const cached = cache.get(cacheKey(entityType, entityId))

  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value)

  return new Promise((resolve) => {
    const queue = queues.get(entityType) ?? new Map<string, Waiter[]>()
    const waiters = queue.get(entityId) ?? []
    waiters.push(resolve)
    queue.set(entityId, waiters)
    queues.set(entityType, queue)
    schedule()
  })
}

/** Test-only reset; module state otherwise lives for the browser session. */
export function __resetEntityMetricsForTests(): void {
  cache.clear()
  queues.clear()

  if (flushTimer !== undefined) {
    clearTimeout(flushTimer)
    flushTimer = undefined
  }
}
