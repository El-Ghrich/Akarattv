'use client'

import { useTranslation } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'

import { useEntityMetrics } from '../../client/useEntityMetrics'
import { adAlertFieldsFromRow, getAdAlerts } from '../../lib/adAlerts'
import { formatSplitCount, reportCopy, reportLanguage } from '../AdsReport/copy'

/**
 * Lifetime views and clicks for one ad, plus the two list warnings. The cell
 * reads rolled-up totals only and degrades to a dash when analytics is
 * unavailable, so the Ads list still opens when the analytics database is down.
 */
export function AdMetricsCell({ rowData }: DefaultCellComponentProps) {
  const { i18n } = useTranslation()
  const copy = reportCopy(reportLanguage(i18n.language))
  const number = new Intl.NumberFormat(reportLanguage(i18n.language))
  const id = rowData?.id as number | string | undefined
  const { loading, totals } = useEntityMetrics('ad', id)
  // Alerts stay hidden until totals are known; a failed request must not be
  // mistaken for an active campaign with zero views.
  const alerts = totals ? getAdAlerts(adAlertFieldsFromRow(rowData ?? {}), totals, new Date()) : []

  if (loading) {
    return <span className="akarat-metrics akarat-metrics--loading">…</span>
  }

  if (!totals) {
    return <span className="akarat-metrics akarat-metrics--unavailable">—</span>
  }

  const tooltip = [
    `${number.format(totals.views)} ${copy.views} (${formatSplitCount(copy, number.format(totals.consentedViews), number.format(totals.anonymousViews))})`,
    `${number.format(totals.clicks)} ${copy.clicks} (${formatSplitCount(copy, number.format(totals.consentedClicks), number.format(totals.anonymousClicks))})`,
  ].join(' · ')

  return (
    <span className="akarat-metrics">
      <span className="akarat-metrics__value" title={tooltip}>
        {number.format(totals.views)} {copy.views}
        {' · '}
        {number.format(totals.clicks)} {copy.clicks}
      </span>
      {alerts.map((alert) => (
        <span className={`akarat-metrics__alert akarat-metrics__alert--${alert}`} key={alert}>
          {alert === 'ending-soon' ? copy.endingSoon : copy.noViews}
        </span>
      ))}
    </span>
  )
}
