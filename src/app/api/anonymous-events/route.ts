import { getPayload } from 'payload'

import config from '@/payload.config'
import { gpcHeaderOptedOut, isAnonymousAnalyticsEnabled } from '@/features/analytics/lib/anonymousFlag'
import { isBotUserAgent } from '@/features/analytics/server/botFilter'
import { ingestAnonymousEventBatch } from '@/features/analytics/server/ingest'
import { analyticsStore } from '@/features/analytics/server/store'
import { ANALYTICS_MAX_BODY_BYTES } from '@/features/analytics/types'

const NO_STORE = { 'Cache-Control': 'no-store' } as const

/** Like the consent beacon, this route always answers with an empty success. */
const accepted = (): Response => new Response(null, { headers: NO_STORE, status: 204 })

export async function POST(request: Request): Promise<Response> {
  try {
    if (!isAnonymousAnalyticsEnabled() || gpcHeaderOptedOut(request.headers)) return accepted()

    const mediaType = (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase()
    if (mediaType !== 'application/json') return accepted()

    const contentLength = Number(request.headers.get('content-length') ?? 0)
    if (Number.isFinite(contentLength) && contentLength > ANALYTICS_MAX_BODY_BYTES) {
      return accepted()
    }

    const expectedOrigin = new URL(request.url).origin
    const origin = request.headers.get('origin')
    if (origin && origin !== expectedOrigin) return accepted()

    if (isBotUserAgent(request.headers.get('user-agent'))) return accepted()

    let body: unknown
    try {
      const rawBody = await request.text()
      if (Buffer.byteLength(rawBody, 'utf8') > ANALYTICS_MAX_BODY_BYTES) return accepted()

      body = JSON.parse(rawBody) as unknown
    } catch {
      return accepted()
    }

    const payload = await getPayload({ config })
    const outcome = await ingestAnonymousEventBatch({
      body,
      expectedOrigin,
      headers: request.headers,
      payload,
      store: analyticsStore,
    })

    if (outcome.reason === 'entity-error' || outcome.reason === 'storage-error') {
      console.error(`[api/anonymous-events] ${outcome.reason}`)
    }

    return accepted()
  } catch (error) {
    console.error('[api/anonymous-events] Unexpected ingestion error', error)

    return accepted()
  }
}
