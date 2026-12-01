import { getPayload } from 'payload'

import config from '@payload-config'
import { checkRole } from '@/access'
import { ReportRangeError, resolveReportRange } from '@/features/analytics/lib/reportRange'
import { buildAdvertiserCsv } from '@/features/analytics/lib/reporting'
import { loadAdsReportData } from '@/features/analytics/server/reportData'
import type { User } from '@/payload-types'

export const dynamic = 'force-dynamic'

const filenamePart = (value: string) => value.replace(/[^a-z0-9-]+/gi, '-').replace(/^-+|-+$/g, '')

/**
 * Client CSV for one advertiser. The admin report links here with the same
 * date range that is on screen, so the numbers always match the view.
 */
export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })

  if (!checkRole('admin', user as User | null)) {
    return new Response('Forbidden', { status: 403 })
  }

  const url = new URL(request.url)
  const advertiserId = url.searchParams.get('advertiser')

  if (!advertiserId) {
    return new Response('Choose one advertiser to export.', { status: 400 })
  }

  let range

  try {
    range = resolveReportRange({
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to'),
    })
  } catch (error) {
    if (error instanceof ReportRangeError) {
      return new Response(error.message, { status: 400 })
    }

    throw error
  }

  try {
    const data = await loadAdsReportData(payload, range, advertiserId)
    const advertiserName =
      data.advertisers[0]?.advertiserName ?? `Advertiser #${advertiserId}`
    const csv = buildAdvertiserCsv({
      advertiserName,
      ads: data.ads,
      period: range,
    })
    const filename = `ads-${filenamePart(advertiserName) || advertiserId}-${range.startDay}-${range.endDay}.csv`

    return new Response(csv, {
      headers: {
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="${filename}"`,
        'content-type': 'text/csv; charset=utf-8',
      },
    })
  } catch (error) {
    console.error('[analytics/ads-report] CSV export failed', error)

    return new Response('The analytics store is unavailable.', { status: 503 })
  }
}
