'use client'

import { useTranslation } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'

import { useEntityMetrics } from '../../client/useEntityMetrics'
import { formatSplitCount, reportCopy, reportLanguage } from '../AdsReport/copy'

/**
 * Lifetime article views for the Articles list. The aggregate starts at the
 * first recorded day, and an article cannot be viewed before it is published,
 * so this is the "all views since publication" number the editors asked for.
 */
export function ArticleViewsCell({ rowData }: DefaultCellComponentProps) {
  const { i18n } = useTranslation()
  const language = reportLanguage(i18n.language)
  const copy = reportCopy(language)
  const number = new Intl.NumberFormat(language)
  const id = rowData?.id as number | string | undefined
  const { loading, totals } = useEntityMetrics('article', id)

  if (loading) {
    return <span className="akarat-metrics akarat-metrics--loading">…</span>
  }

  if (!totals) {
    return <span className="akarat-metrics akarat-metrics--unavailable">—</span>
  }

  const tooltip = `${number.format(totals.views)} ${copy.views} (${formatSplitCount(copy, number.format(totals.consentedViews), number.format(totals.anonymousViews))})`

  return (
    <span
      aria-label={tooltip}
      className="akarat-metrics__value"
      title={tooltip}
    >
      {number.format(totals.views)}
    </span>
  )
}
