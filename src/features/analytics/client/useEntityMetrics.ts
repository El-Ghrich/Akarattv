'use client'

import { useEffect, useState } from 'react'

import { requestEntityMetric, type EntityMetricTotals } from './entityMetrics'

type MetricsEntityType = 'ad' | 'article'

/**
 * Reads one entity's lifetime rolled-up totals through the shared batcher.
 * Loading and failure are kept distinct: a null result means the analytics
 * store could not answer, so callers can avoid showing "no views" warnings
 * just because a request failed.
 */
export function useEntityMetrics(
  entityType: MetricsEntityType,
  entityId: string | number | null | undefined,
): { loading: boolean; totals: EntityMetricTotals | null } {
  const [state, setState] = useState<{ loading: boolean; totals: EntityMetricTotals | null }>({
    loading: entityId !== null && entityId !== undefined,
    totals: null,
  })

  useEffect(() => {
    if (entityId === null || entityId === undefined) {
      setState({ loading: false, totals: null })
      return
    }

    let active = true
    setState({ loading: true, totals: null })

    requestEntityMetric(entityType, String(entityId)).then((totals) => {
      if (active) setState({ loading: false, totals })
    })

    return () => {
      active = false
    }
  }, [entityId, entityType])

  return state
}
