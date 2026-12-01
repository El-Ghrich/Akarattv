import type { DailyPoint } from '../../lib/reporting'

import type { ReportCopy } from './copy'

type DailyBarsProps = {
  compact?: boolean
  copy: ReportCopy
  series: DailyPoint[]
}

/**
 * Dependency-free bar chart. Each day has one bar for views and one for clicks,
 * both scaled against the same maximum so the comparison stays honest.
 */
export function DailyBars({ compact = false, copy, series }: DailyBarsProps) {
  const max = Math.max(
    1,
    ...series.map((point) => point.views),
    ...series.map((point) => point.clicks),
  )

  return (
    <div
      aria-label={copy.chartTitle}
      className={`akarat-report-bars${compact ? ' akarat-report-bars--compact' : ''}`}
      role="img"
    >
      {series.map((point) => (
        <div
          className="akarat-report-bars__day"
          key={point.day}
          title={`${point.day}: ${point.views} ${copy.views} · ${point.clicks} ${copy.clicks}`}
        >
          <span className="akarat-report-bars__track">
            <span
              className="akarat-report-bars__bar akarat-report-bars__bar--views"
              style={{ height: `${Math.max(point.views > 0 ? 3 : 0, (point.views / max) * 100)}%` }}
            />
            <span
              className="akarat-report-bars__bar akarat-report-bars__bar--clicks"
              style={{ height: `${Math.max(point.clicks > 0 ? 3 : 0, (point.clicks / max) * 100)}%` }}
            />
          </span>
          {compact ? null : <span className="akarat-report-bars__label">{point.day.slice(5)}</span>}
        </div>
      ))}
    </div>
  )
}
