import { randomUUID } from 'node:crypto'

import { parseAdClickRequest } from '@/features/ads/lib/adClickRequest'
import { getEligibleAds } from '@/features/ads/lib/adDelivery'
import { validateHttpsUrl } from '@/features/ads/lib/adUrlValidation'
import { referrerTypeFrom } from '@/features/analytics/lib/context'
import { gpcHeaderOptedOut, isAnonymousAnalyticsEnabled } from '@/features/analytics/lib/anonymousFlag'
import {
  consentGrantedFromCookie,
  deviceClassFromUserAgent,
  pagePathFromClickRequest,
} from '@/features/analytics/server/clickContext'
import { countryFromHeaders, getClientIP, visitorHash } from '@/features/analytics/server/identity'
import { isBotUserAgent } from '@/features/analytics/server/botFilter'
import { analyticsStore } from '@/features/analytics/server/store'
import {
  ANALYTICS_CLICK_DEDUPE_MS,
  type AnalyticsEventRow,
  type AnonymousEventRow,
} from '@/features/analytics/types'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' } as const

const notFound = (): Response => new Response(null, { headers: NO_STORE, status: 404 })

const redirectTo = (destination: string): Response =>
  new Response(null, {
    headers: { ...NO_STORE, Location: destination },
    status: 302,
  })

type RouteContext = { params: Promise<{ id: string }> }

/**
 * Ad clicks are logged here instead of in the browser. The destination is read
 * only from the eligible ad record, so query-string tampering cannot turn the
 * route into an open redirect.
 */
export async function GET(request: Request, { params }: RouteContext): Promise<Response> {
  const { id } = await params
  const url = new URL(request.url)
  const parsed = parseAdClickRequest(id, url.searchParams)
  if (!parsed.ok) return notFound()

  let destination: string
  try {
    const ads = await getEligibleAds({
      ...(parsed.value.category ? { category: parsed.value.category } : {}),
      locale: parsed.value.locale,
      slot: parsed.value.slot,
    })
    const ad = ads.find((candidate) => candidate.id === parsed.value.adId)

    if (!ad || validateHttpsUrl(ad.link) !== true) return notFound()

    destination = ad.link
  } catch {
    return notFound()
  }

  const userAgent = request.headers.get('user-agent')
  const now = new Date()
  const consentGranted = consentGrantedFromCookie(request.headers.get('cookie'))

  if (isBotUserAgent(userAgent)) return redirectTo(destination)

  const anonymousAllowed =
    !consentGranted &&
    isAnonymousAnalyticsEnabled() &&
    !gpcHeaderOptedOut(request.headers)

  if (!consentGranted && !anonymousAllowed) return redirectTo(destination)

  try {
    if (consentGranted) {
      const ip = getClientIP(request.headers)
      const hash = visitorHash(ip, userAgent, now)
      const claimed = await analyticsStore.claimClick({
        dedupeMs: ANALYTICS_CLICK_DEDUPE_MS,
        entityId: String(parsed.value.adId),
        now,
        slot: parsed.value.slot,
        visitorHash: hash,
      })

      if (claimed) {
        const row: AnalyticsEventRow = {
          deviceClass: deviceClassFromUserAgent(userAgent),
          entityId: String(parsed.value.adId),
          entityType: 'ad',
          eventCountry: countryFromHeaders(request.headers),
          eventType: 'ad_click',
          locale: parsed.value.locale,
          occurredAt: now,
          pagePath: pagePathFromClickRequest({
            origin: url.origin,
            pagePath: parsed.value.pagePath,
            referer: request.headers.get('referer'),
          }),
          referrerType: referrerTypeFrom(request.headers.get('referer'), url.origin),
          slot: parsed.value.slot,
          visitorHash: hash,
        }

        await analyticsStore.writeEvents([row])
      }
    } else {
      const row: AnonymousEventRow = {
        entityId: String(parsed.value.adId),
        entityType: 'ad',
        eventId: randomUUID(),
        eventType: 'ad_click',
        locale: parsed.value.locale,
        occurredAt: now,
        slot: parsed.value.slot,
      }

      await analyticsStore.writeAnonymousEvents([row])
    }
  } catch (error) {
    console.error('[api/ads/[id]/click] Unable to log click', error)
  }

  return redirectTo(destination)
}
