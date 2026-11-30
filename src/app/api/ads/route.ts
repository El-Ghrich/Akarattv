import { getPayload } from 'payload'

import { isAdminOrEditor } from '@/access'
import config from '@/payload.config'
import type { User } from '@/payload-types'
import { AD_CACHE_CONTROL } from '@/features/ads/lib/adCache'
import { getEligibleAds } from '@/features/ads/lib/adDelivery'
import { isLocale, parseAdRequest } from '@/features/ads/lib/adRequest'
import type { Locale } from '@/i18n/routing'
import {
  adminFieldErrors,
  adminValidationBody,
  isAdminValidationError,
} from '@/shared/lib/adminErrors'

const NO_STORE = { 'Cache-Control': 'no-store' } as const

const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

type ParsedBody =
  | { data: Record<string, unknown>; ok: true }
  | { error: string; ok: false; status: number }

const invalid = (status: number, error: string): ParsedBody => ({ error, ok: false, status })

/**
 * The Payload admin always submits a FormData wrapper, even for collections
 * without a top-level upload field: the document is the `_payload` JSON field.
 * A same-origin check keeps that cookie-authenticated multipart route out of
 * reach of cross-site HTML forms; JSON clients are already protected by CORS
 * preflight.
 */
const parseBody = async (request: Request): Promise<ParsedBody> => {
  const contentType = request.headers.get('content-type') ?? ''
  const mediaType = contentType.split(';')[0]?.trim().toLowerCase()

  if (mediaType === 'application/json') {
    let value: unknown

    try {
      value = await request.json()
    } catch {
      return invalid(400, 'Invalid JSON body.')
    }

    if (!isJsonObject(value)) return invalid(400, 'Expected a JSON object.')

    return { data: value, ok: true }
  }

  if (mediaType === 'multipart/form-data') {
    if (!/(?:^|;)\s*boundary\s*=/i.test(contentType)) {
      return invalid(415, 'Expected a multipart boundary.')
    }

    const origin = request.headers.get('origin')
    if (origin !== new URL(request.url).origin) return invalid(403, 'Invalid origin.')

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return invalid(400, 'Invalid multipart body.')
    }

    const payloadField = form.get('_payload')
    if (typeof payloadField !== 'string') return invalid(400, 'Expected a _payload field.')

    try {
      const value: unknown = JSON.parse(payloadField)
      if (!isJsonObject(value)) return invalid(400, 'Expected a JSON object.')

      return { data: value, ok: true }
    } catch {
      return invalid(400, 'Invalid _payload JSON.')
    }
  }

  return invalid(415, 'Expected application/json or multipart/form-data.')
}

/**
 * Public ad feed. The page shell stays cacheable; the browser calls this after
 * hydration. Only the encoded query inputs select a shared cache entry.
 */
export async function GET(request: Request): Promise<Response> {
  const parsed = parseAdRequest(new URL(request.url).searchParams)

  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400 })
  }

  try {
    const ads = await getEligibleAds(parsed.value, {})

    return Response.json({ ads }, { headers: { 'Cache-Control': AD_CACHE_CONTROL } })
  } catch {
    return Response.json({ error: 'Unable to load ads.' }, { status: 500 })
  }
}

/**
 * Authenticated creation endpoint. The static /api/ads route shadows Payload's
 * generic /api/[...slug] handler, so ad authors need a POST here. Payload still
 * owns validation and access control; this handler authenticates the call and
 * returns the created document in Payload's expected `{ doc }` shape.
 */
export async function POST(request: Request): Promise<Response> {
  const parsedBody = await parseBody(request)
  if (!parsedBody.ok) {
    return Response.json(
      { error: parsedBody.error },
      { status: parsedBody.status, headers: NO_STORE },
    )
  }

  // Payload admin submits the active editor locale on the form action. Forward
  // it to the local API so localized fields are stored in the locale the author
  // is actually editing instead of always falling back to the default locale.
  const requestedLocale = new URL(request.url).searchParams.get('locale')?.trim()
  if (requestedLocale && !isLocale(requestedLocale)) {
    return Response.json(
      { error: 'Unsupported locale.' },
      { status: 400, headers: NO_STORE },
    )
  }
  const locale: Locale | undefined = requestedLocale && isLocale(requestedLocale)
    ? requestedLocale
    : undefined

  const payload = await getPayload({ config })

  let user: Awaited<ReturnType<typeof payload.auth>>['user']
  try {
    user = (await payload.auth({ headers: request.headers })).user
  } catch {
    return Response.json(
      { error: 'Unauthorized.' },
      { status: 401, headers: NO_STORE },
    )
  }

  if (!user) {
    return Response.json(
      { error: 'Unauthorized.' },
      { status: 401, headers: NO_STORE },
    )
  }

  if (!isAdminOrEditor({ req: { user: user as User | null } })) {
    return Response.json(
      { error: 'Forbidden.' },
      { status: 403, headers: NO_STORE },
    )
  }

  try {
    const created = await payload.create({
      collection: 'ads',
      data: parsedBody.data as never,
      depth: 0,
      ...(locale ? { locale } : {}),
      overrideAccess: false,
      user,
    })

    return Response.json(
      { doc: created },
      { status: 201, headers: NO_STORE },
    )
  } catch (error) {
    const validation = isAdminValidationError(error)
    const unauthorized = error instanceof Error && error.name === 'Forbidden'

    if (validation) {
      return Response.json(
        adminValidationBody({
          details: adminFieldErrors(error),
          fallbackMessage: 'Invalid ad data.',
        }),
        { status: 400, headers: NO_STORE },
      )
    }

    if (!unauthorized) console.error('[api/ads] Unexpected creation error', error)

    return Response.json(
      { error: unauthorized ? 'Forbidden.' : 'Unable to create ad.' },
      { status: unauthorized ? 403 : 500, headers: NO_STORE },
    )
  }
}
