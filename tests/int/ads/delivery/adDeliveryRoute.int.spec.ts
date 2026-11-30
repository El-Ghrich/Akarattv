import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PUBLIC_AD, SLOT } from './fixtures'

const { getEligibleAds, getPayload, auth, create, ValidationError } = vi.hoisted(() => {
  class ValidationError extends Error {
    data: { errors?: Array<{ message: string; path: string }> }

    constructor(results: { errors?: Array<{ message: string; path: string }> }) {
      super('The following fields are invalid: delivery.endDate')
      this.data = results
      this.name = 'ValidationError'
    }
  }

  return {
    getEligibleAds: vi.fn(),
    getPayload: vi.fn(),
    auth: vi.fn(),
    create: vi.fn(),
    ValidationError,
  }
})

vi.mock('@/features/ads/lib/adDelivery', () => ({ getEligibleAds }))
vi.mock('payload', () => ({ getPayload, ValidationError }))
vi.mock('@/payload.config', () => ({ default: {} }))

import * as route from '@/app/api/ads/route'

const request = (query = '') =>
  new Request(`https://example.com/api/ads${query ? `?${query}` : ''}`)

const post = (body: unknown, query = '') =>
  new Request(`https://example.com/api/ads${query ? `?${query}` : ''}`, {
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })

const multipartPost = (body: unknown, origin = 'https://example.com', query = '') => {
  const form = new FormData()
  form.set('_payload', JSON.stringify(body))

  return new Request(`https://example.com/api/ads${query ? `?${query}` : ''}`, {
    body: form,
    headers: { origin },
    method: 'POST',
  })
}

const validQuery = `locale=ar&slot=${encodeURIComponent(SLOT)}`
const adData = { internalName: 'New ad' }
const editor = { id: 1, roles: 'editor' }
const admin = { id: 2, roles: 'admin' }

describe('public ad delivery route', () => {
  beforeEach(() => {
    getEligibleAds.mockReset()
  })

  it('returns eligible ads with CDN cache headers', async () => {
    getEligibleAds.mockResolvedValue([PUBLIC_AD])

    const response = await route.GET(request(validQuery))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ ads: [PUBLIC_AD] })
    expect(response.headers.get('cache-control')).toContain('s-maxage=60')
    expect(getEligibleAds).toHaveBeenCalledWith({ locale: 'ar', slot: SLOT }, expect.anything())
  })

  it('passes a category through to the loader when provided', async () => {
    getEligibleAds.mockResolvedValue([])

    await route.GET(request(`${validQuery}&category=economy`))

    expect(getEligibleAds).toHaveBeenCalledWith(
      { category: 'economy', locale: 'ar', slot: SLOT },
      expect.anything(),
    )
  })

  it('returns an empty array when no ad is eligible', async () => {
    getEligibleAds.mockResolvedValue([])

    const response = await route.GET(request(validQuery))

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ads: [] })
  })

  it('rejects invalid slot and locale without querying ads', async () => {
    const badSlot = await route.GET(request('locale=ar&slot=unknown'))
    const badLocale = await route.GET(request(`locale=en&slot=${encodeURIComponent(SLOT)}`))

    expect(badSlot.status).toBe(400)
    expect(badLocale.status).toBe(400)
    expect(getEligibleAds).not.toHaveBeenCalled()
  })

  it('does not leak loader error details', async () => {
    getEligibleAds.mockRejectedValue(new Error('database password is secret'))

    const response = await route.GET(request(validQuery))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(JSON.stringify(body)).not.toContain('database password')
  })
})

describe('authenticated ad creation route', () => {
  beforeEach(() => {
    getPayload.mockReset()
    auth.mockReset()
    create.mockReset()

    getPayload.mockResolvedValue({ auth, create })
    auth.mockResolvedValue({ user: null })
    create.mockResolvedValue({ id: 7 })
  })

  it('rejects unauthenticated calls without creating an ad', async () => {
    const response = await route.POST(post(adData))

    expect(response.status).toBe(401)
    expect(create).not.toHaveBeenCalled()
  })

  it('rejects users without an advertising role', async () => {
    auth.mockResolvedValue({ user: { id: 3, roles: null } })

    const response = await route.POST(post(adData))

    expect(response.status).toBe(403)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([editor, admin])('lets an authorized user create an ad', async (user) => {
    auth.mockResolvedValue({ user })

    const response = await route.POST(post(adData))

    expect(response.status).toBe(201)
    expect(create).toHaveBeenCalledWith({
      collection: 'ads',
      data: adData,
      depth: 0,
      overrideAccess: false,
      user,
    })
    await expect(response.json()).resolves.toEqual({ doc: { id: 7 } })
  })

  it('forwards the Payload admin editor locale to the local API', async () => {
    auth.mockResolvedValue({ user: editor })

    const response = await route.POST(post(adData, 'locale=fr'))

    expect(response.status).toBe(201)
    expect(create).toHaveBeenCalledWith({
      collection: 'ads',
      data: adData,
      depth: 0,
      locale: 'fr',
      overrideAccess: false,
      user: editor,
    })
  })

  it('rejects an unsupported editor locale before authenticating', async () => {
    auth.mockResolvedValue({ user: editor })

    const response = await route.POST(post(adData, 'locale=en'))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'Unsupported locale.' })
    expect(auth).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it('accepts the FormData body that the Payload admin sends', async () => {
    auth.mockResolvedValue({ user: editor })

    const response = await route.POST(multipartPost(adData))

    expect(response.status).toBe(201)
    expect(create).toHaveBeenCalledWith({
      collection: 'ads',
      data: adData,
      depth: 0,
      overrideAccess: false,
      user: editor,
    })
  })

  it('forwards the editor locale on multipart admin submissions', async () => {
    auth.mockResolvedValue({ user: editor })

    const response = await route.POST(multipartPost(adData, 'https://example.com', 'locale=fr'))

    expect(response.status).toBe(201)
    expect(create).toHaveBeenCalledWith({
      collection: 'ads',
      data: adData,
      depth: 0,
      locale: 'fr',
      overrideAccess: false,
      user: editor,
    })
  })

  it('rejects multipart posts from another origin before authenticating', async () => {
    auth.mockResolvedValue({ user: editor })

    const response = await route.POST(multipartPost(adData, 'https://evil.example'))

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ error: 'Invalid origin.' })
    expect(auth).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it('rejects multipart posts without a _payload field', async () => {
    auth.mockResolvedValue({ user: editor })
    const form = new FormData()
    form.set('internalName', 'New ad')

    const response = await route.POST(
      new Request('https://example.com/api/ads', {
        body: form,
        headers: { origin: 'https://example.com' },
        method: 'POST',
      }),
    )

    expect(response.status).toBe(400)
    expect(create).not.toHaveBeenCalled()
  })

  it('returns the created document for the Payload admin redirect', async () => {
    auth.mockResolvedValue({ user: editor })
    create.mockResolvedValue({ id: 7, internalName: 'New ad' })

    const response = await route.POST(post(adData))

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({
      doc: { id: 7, internalName: 'New ad' },
    })
  })

  it('passes request headers to Payload authentication', async () => {
    auth.mockResolvedValue({ user: editor })

    await route.POST(post(adData))

    expect(auth).toHaveBeenCalledWith(expect.objectContaining({ headers: expect.any(Headers) }))
  })

  it('rejects invalid JSON or a non-object body', async () => {
    auth.mockResolvedValue({ user: editor })

    const badJson = new Request('https://example.com/api/ads', {
      body: 'not json',
      headers: { 'content-type': 'application/json' },
      method: 'POST',
    })

    expect((await route.POST(badJson)).status).toBe(400)
    expect((await route.POST(post([]))).status).toBe(400)

    const formPost = new Request('https://example.com/api/ads', {
      body: JSON.stringify(adData),
      headers: { 'content-type': 'text/plain' },
      method: 'POST',
    })

    expect((await route.POST(formPost)).status).toBe(415)
    expect(create).not.toHaveBeenCalled()
  })

  it('returns every Payload field error with its path and message', async () => {
    auth.mockResolvedValue({ user: editor })
    create.mockRejectedValue(
      new ValidationError({
        errors: [
          { message: 'End date must be after start date.', path: 'delivery.endDate' },
          { message: 'Choose a valid ad slot.', path: 'identity.slot' },
        ],
      }),
    )

    const response = await route.POST(post(adData))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.details).toEqual([
      { field: 'delivery.endDate', message: 'End date must be after start date.' },
      { field: 'identity.slot', message: 'Choose a valid ad slot.' },
    ])
    expect(body.error).toContain('delivery.endDate: End date must be after start date.')
    expect(body.error).toContain('identity.slot: Choose a valid ad slot.')
    expect(body.errors).toEqual([
      {
        data: {
          errors: [
            {
              message: 'delivery.endDate: End date must be after start date.',
              path: 'delivery.endDate',
            },
            { message: 'identity.slot: Choose a valid ad slot.', path: 'identity.slot' },
          ],
        },
        message: body.error,
      },
    ])
  })

  it('keeps a validation fallback when Payload reports no field errors', async () => {
    auth.mockResolvedValue({ user: editor })
    create.mockRejectedValue(new ValidationError({}))

    const response = await route.POST(post(adData))
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body).toEqual({
      details: [],
      error: 'Invalid ad data.',
      errors: [{ message: 'Invalid ad data.' }],
    })
  })

  it('does not leak unexpected creation errors', async () => {
    auth.mockResolvedValue({ user: editor })
    create.mockRejectedValue(new Error('database password is secret'))

    const response = await route.POST(post(adData))

    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain('database password')
  })
})
