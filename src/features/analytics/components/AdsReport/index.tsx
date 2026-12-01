import type { AdminViewServerProps } from 'payload'

import { checkRole } from '@/access'
import {
  ReportRangeError,
  resolveReportRange,
  type ReportRange,
  type ReportRangeReason,
} from '@/features/analytics/lib/reportRange'
import {
  formatCtrPercent,
  mergePerformanceSeries,
  type AdPerformance,
  type AdvertiserPerformance,
} from '@/features/analytics/lib/reporting'
import { loadAdsReportData, type AdsReportData } from '@/features/analytics/server/reportData'
import type { User } from '@/payload-types'

import { DailyBars } from './DailyBars'
import { ReportControls } from './ReportControls'
import { formatSplitCount, reportCopy, reportLanguage } from './copy'

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value

const csvHref = (range: ReportRange, advertiserId: string) => {
  const params = new URLSearchParams({
    advertiser: advertiserId,
    from: range.startDay,
    to: range.endDay,
  })

  return `/api/analytics/ads-report?${params.toString()}`
}

const periodRange = (range: ReportRange) => `${range.startDay} — ${range.endDay}`

export async function AdsReportView(props: AdminViewServerProps) {
  const language = reportLanguage(props.i18n.language)
  const copy = reportCopy(language)

  if (!checkRole('admin', props.user as User | null | undefined)) {
    return (
      <div className="akarat-report">
        <h1 className="akarat-report__title">{copy.title}</h1>
        <p className="akarat-report__notice">{copy.unauthorized}</p>
      </div>
    )
  }

  const params = props.searchParams ?? {}
  const requestedFrom = first(params.from)
  const requestedTo = first(params.to)
  const advertiser = first(params.advertiser) ?? ''
  const view = first(params.view) === 'advertisers' ? 'advertisers' : 'ads'

  let range: ReportRange
  let rangeError: ReportRangeReason | null = null

  try {
    range = resolveReportRange({ from: requestedFrom, to: requestedTo })
  } catch (error) {
    range = resolveReportRange({})
    rangeError = error instanceof ReportRangeError ? error.reason : 'invalid'
  }

  let data: AdsReportData = { ads: [], advertisers: [], advertiserOptions: [] }
  let unavailable = false

  try {
    data = await loadAdsReportData(props.payload, range, advertiser || null)
  } catch (error) {
    console.error('[analytics/ads-report] report load failed', error)
    unavailable = true
  }

  const views = data.ads.reduce((sum, ad) => sum + ad.views, 0)
  const clicks = data.ads.reduce((sum, ad) => sum + ad.clicks, 0)
  const consentedViews = data.ads.reduce((sum, ad) => sum + ad.consentedViews, 0)
  const anonymousViews = data.ads.reduce((sum, ad) => sum + ad.anonymousViews, 0)
  const consentedClicks = data.ads.reduce((sum, ad) => sum + ad.consentedClicks, 0)
  const anonymousClicks = data.ads.reduce((sum, ad) => sum + ad.anonymousClicks, 0)
  const merged = mergePerformanceSeries(data.ads)
  const series = range.days.map(
    (day) => merged.find((point) => point.day === day) ?? { day, views: 0, clicks: 0 },
  )
  const formatNumber = new Intl.NumberFormat(language)

  return (
    <div className="akarat-report">
      <header className="akarat-report__header">
        <div>
          <h1 className="akarat-report__title">{copy.title}</h1>
          <p className="akarat-report__subtitle">
            {copy.subtitle} {copy.splitNote}
          </p>
        </div>
        <span className="akarat-report__period">{periodRange(range)}</span>
      </header>

      <ReportControls
        advertiser={advertiser}
        advertisers={data.advertiserOptions}
        copy={copy}
        from={range.startDay}
        to={range.endDay}
        view={view}
      />

      {rangeError ? <p className="akarat-report__notice">{copy.rangeErrors[rangeError]}</p> : null}

      {unavailable ? (
        <div className="akarat-report__notice akarat-report__notice--error">
          <strong>{copy.unavailable}</strong>
          <span>{copy.unavailableHint}</span>
        </div>
      ) : null}

      <section className="akarat-report__cards" aria-label={copy.total}>
        <div className="akarat-report__card">
          <span>{copy.views}</span>
          <strong>{formatNumber.format(views)}</strong>
          <small>
            {formatSplitCount(
              copy,
              formatNumber.format(consentedViews),
              formatNumber.format(anonymousViews),
            )}
          </small>
        </div>
        <div className="akarat-report__card">
          <span>{copy.clicks}</span>
          <strong>{formatNumber.format(clicks)}</strong>
          <small>
            {formatSplitCount(
              copy,
              formatNumber.format(consentedClicks),
              formatNumber.format(anonymousClicks),
            )}
          </small>
        </div>
        <div className="akarat-report__card">
          <span>{copy.ctr}</span>
          <strong>{formatCtrPercent(views > 0 ? (clicks / views) * 100 : 0)}</strong>
        </div>
        <div className="akarat-report__card">
          <span>{copy.adsCount}</span>
          <strong>{formatNumber.format(data.ads.length)}</strong>
        </div>
      </section>

      <section className="akarat-report__panel" aria-label={copy.chartTitle}>
        <div className="akarat-report__panel-heading">
          <h2>{copy.chartTitle}</h2>
          <div className="akarat-report__legend">
            <span className="akarat-report__legend-item akarat-report__legend-item--views">
              {copy.views}
            </span>
            <span className="akarat-report__legend-item akarat-report__legend-item--clicks">
              {copy.clicks}
            </span>
          </div>
        </div>
        <DailyBars copy={copy} series={series} />
      </section>

      {view === 'advertisers' ? (
        <AdvertisersTable
          advertisers={data.advertisers}
          copy={copy}
          formatNumber={formatNumber}
          range={range}
        />
      ) : (
        <AdsTable ads={data.ads} copy={copy} formatNumber={formatNumber} />
      )}

      {!unavailable && data.ads.length === 0 ? (
        <p className="akarat-report__notice">{copy.noData}</p>
      ) : null}
    </div>
  )
}

type TableProps = {
  copy: ReturnType<typeof reportCopy>
  formatNumber: Intl.NumberFormat
}

function AdsTable({ ads, copy, formatNumber }: TableProps & { ads: AdPerformance[] }) {
  return (
    <section className="akarat-report__panel">
      <table className="akarat-report__table">
        <thead>
          <tr>
            <th>{copy.ad}</th>
            <th>{copy.advertiser}</th>
            <th>{copy.slot}</th>
            <th className="is-number">{copy.views}</th>
            <th className="is-number">{copy.clicks}</th>
            <th className="is-number">{copy.ctr}</th>
            <th>{copy.trend}</th>
          </tr>
        </thead>
        <tbody>
          {ads.map((ad) => (
            <tr key={ad.adId}>
              <td>{ad.adName}</td>
              <td>{ad.advertiserName}</td>
              <td>{ad.slot ?? '—'}</td>
              <td className="is-number">
                <span>{formatNumber.format(ad.views)}</span>
                <small className="akarat-report__split">
                  {formatSplitCount(
                    copy,
                    formatNumber.format(ad.consentedViews),
                    formatNumber.format(ad.anonymousViews),
                  )}
                </small>
              </td>
              <td className="is-number">
                <span>{formatNumber.format(ad.clicks)}</span>
                <small className="akarat-report__split">
                  {formatSplitCount(
                    copy,
                    formatNumber.format(ad.consentedClicks),
                    formatNumber.format(ad.anonymousClicks),
                  )}
                </small>
              </td>
              <td className="is-number">{formatCtrPercent(ad.ctrPercent)}</td>
              <td>
                <DailyBars compact copy={copy} series={ad.series} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function AdvertisersTable({
  advertisers,
  copy,
  formatNumber,
  range,
}: TableProps & { advertisers: AdvertiserPerformance[]; range: ReportRange }) {
  return (
    <section className="akarat-report__panel">
      <table className="akarat-report__table">
        <thead>
          <tr>
            <th>{copy.advertiser}</th>
            <th className="is-number">{copy.adsCount}</th>
            <th className="is-number">{copy.views}</th>
            <th className="is-number">{copy.clicks}</th>
            <th className="is-number">{copy.ctr}</th>
            <th>{copy.trend}</th>
            <th>CSV</th>
          </tr>
        </thead>
        <tbody>
          {advertisers.map((advertiser) => (
            <tr key={advertiser.advertiserId ?? 'unknown'}>
              <td>
                <details>
                  <summary>{advertiser.advertiserName}</summary>
                  <ul className="akarat-report__ad-list">
                    {advertiser.ads.map((ad) => (
                      <li key={ad.adId}>
                        <span>{ad.adName}</span>
                        <span>
                          {formatNumber.format(ad.views)} {copy.views} (
                          {formatSplitCount(
                            copy,
                            formatNumber.format(ad.consentedViews),
                            formatNumber.format(ad.anonymousViews),
                          )}
                          ) · {formatNumber.format(ad.clicks)} {copy.clicks} (
                          {formatSplitCount(
                            copy,
                            formatNumber.format(ad.consentedClicks),
                            formatNumber.format(ad.anonymousClicks),
                          )}
                          )
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </td>
              <td className="is-number">{formatNumber.format(advertiser.ads.length)}</td>
              <td className="is-number">
                <span>{formatNumber.format(advertiser.views)}</span>
                <small className="akarat-report__split">
                  {formatSplitCount(
                    copy,
                    formatNumber.format(advertiser.consentedViews),
                    formatNumber.format(advertiser.anonymousViews),
                  )}
                </small>
              </td>
              <td className="is-number">
                <span>{formatNumber.format(advertiser.clicks)}</span>
                <small className="akarat-report__split">
                  {formatSplitCount(
                    copy,
                    formatNumber.format(advertiser.consentedClicks),
                    formatNumber.format(advertiser.anonymousClicks),
                  )}
                </small>
              </td>
              <td className="is-number">{formatCtrPercent(advertiser.ctrPercent)}</td>
              <td>
                <DailyBars compact copy={copy} series={advertiser.series} />
              </td>
              <td>
                {advertiser.advertiserId ? (
                  <a
                    className="akarat-report__csv-link"
                    href={csvHref(range, advertiser.advertiserId)}
                  >
                    {copy.exportCsv}
                  </a>
                ) : (
                  '—'
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
