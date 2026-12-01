// @vitest-environment node

import { getPayload } from 'payload'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { POST } from '@/app/api/ads/route'
import config from '@/payload.config'

type ID = number | string
type RecordData = Record<string, unknown>

type LocalPayload = {
  create: (args: Record<string, unknown>) => Promise<{ id: ID }>
  delete: (args: Record<string, unknown>) => Promise<unknown>
  find: (args: Record<string, unknown>) => Promise<{
    docs: RecordData[]
    totalDocs: number
  }>
  findByID: (args: Record<string, unknown>) => Promise<RecordData>
  login: (args: Record<string, unknown>) => Promise<{ token?: string }>
  update: (args: Record<string, unknown>) => Promise<RecordData>
}

type TestUser = {
  email: string
  id: ID
  role: 'admin' | 'editor'
  token: string
}

const RUN = Date.now()
const SLOT = 'in-article-1'
const DAY = 24 * 60 * 60 * 1000
const PASSWORD = 'AdsCreateTest1!'
const VALID_MEDIA_NAME = `ads-create-valid-${RUN}.png`
const WRONG_SIZE_MEDIA_NAME = `ads-create-wrong-size-${RUN}.png`
const SCALED_MEDIA_NAME = `ads-create-scaled-${RUN}.png`
const TOO_SMALL_MEDIA_NAME = `ads-create-too-small-${RUN}.png`
const OVERSIZED_MEDIA_NAME = `ads-create-oversized-${RUN}.png`
const TOP_DESKTOP_MEDIA_NAME = `ads-create-top-desktop-${RUN}.png`
const TOP_MOBILE_MEDIA_NAME = `ads-create-top-mobile-${RUN}.png`
const BOTTOM_BAR_MEDIA_NAME = `ads-create-bottom-bar-${RUN}.png`

let payload: LocalPayload
let adminUser: TestUser
let editorUser: TestUser
let advertiserID: ID | undefined
let validCreativeID: ID | undefined
let wrongSizeCreativeID: ID | undefined
let scaledCreativeID: ID | undefined
let tooSmallCreativeID: ID | undefined
let oversizedCreativeID: ID | undefined
let topDesktopCreativeID: ID | undefined
let topMobileCreativeID: ID | undefined
let bottomBarCreativeID: ID | undefined
let arabicOnlyCreativeID: ID | undefined
let frenchOnlyCreativeID: ID | undefined
const mediaIDs: ID[] = []
let adIDs: ID[] = []
const userIDs: ID[] = []
const authorIDs: ID[] = []

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {}

const relationID = (value: unknown): ID | undefined => {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'object') return asRecord(value).id as ID | undefined

  return typeof value === 'number' || typeof value === 'string' ? value : undefined
}

const definedIDs = (values: Array<ID | undefined>): ID[] =>
  values.filter((value): value is ID => value !== undefined)

const nameFor = (caseName: string) => `Ads create ${caseName} ${RUN}`

const deleteIDs = async (collection: string, ids: ID[]) => {
  if (ids.length === 0) return

  await payload.delete({ collection, where: { id: { in: ids } } })
}

const createUser = async (label: string, role: TestUser['role']): Promise<TestUser> => {
  const email = `ads-create-${label}-${RUN}@example.com`
  const created = await payload.create({
    collection: 'users',
    data: { email, name: `Ads Create ${label} ${RUN}`, password: PASSWORD, roles: role },
  })
  userIDs.push(created.id)

  // Users get a linked author profile in an afterChange hook. Track it so a
  // failed run does not leave orphaned public profiles behind.
  const stored = await payload.findByID({ collection: 'users', id: created.id })
  const authorID = relationID(asRecord(stored).author)
  if (authorID !== undefined) authorIDs.push(authorID)

  const login = await payload.login({
    collection: 'users',
    data: { email, password: PASSWORD },
    depth: 0,
  })
  if (!login.token) throw new Error(`No login token was issued for ${label}.`)

  return { email, id: created.id, role, token: login.token }
}

type MediaAlt = Partial<Record<'ar' | 'fr', string>>

const createMedia = async (
  name: string,
  width: number,
  height: number,
  alt: MediaAlt = { ar: 'صورة إعلان', fr: 'Publicité d’essai' },
  noisy = false,
) => {
  const buffer = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#ffffff',
      ...(noisy ? { noise: { type: 'gaussian' as const, mean: 0, sigma: 60 } } : {}),
    },
  })
    .png()
    .toBuffer()

  const firstLocale = alt.ar !== undefined ? 'ar' : 'fr'
  const created = await payload.create({
    collection: 'media',
    data: { alt: alt[firstLocale] ?? '' },
    file: { data: buffer, mimetype: 'image/png', name, size: buffer.length },
    locale: firstLocale,
  })
  mediaIDs.push(created.id)

  const secondLocale = firstLocale === 'ar' ? 'fr' : 'ar'
  if (alt[secondLocale] !== undefined) {
    await payload.update({
      collection: 'media',
      data: { alt: alt[secondLocale] },
      id: created.id,
      locale: secondLocale,
    })
  }

  return created
}

type AdOverrides = {
  creatives?: RecordData
  delivery?: RecordData
  identity?: RecordData
} & RecordData

const adData = (name: string, overrides: AdOverrides = {}) => {
  const { creatives, delivery, identity, ...rest } = overrides

  return {
    internalName: name,
    creatives: {
      desktopCreative: validCreativeID,
      mobileCreative: validCreativeID,
      ...creatives,
    },
    delivery: {
      destinationUrl: 'https://example.com/offers',
      endDate: new Date(Date.now() + DAY).toISOString(),
      labelText: 'إعلان',
      startDate: new Date(Date.now() - DAY).toISOString(),
      weight: 1,
      ...delivery,
    },
    identity: {
      advertiser: advertiserID,
      slot: SLOT,
      status: 'active',
      ...identity,
    },
    ...rest,
  }
}

const createdID = (body: RecordData): ID | undefined => relationID(asRecord(body.doc))

const postAd = async (data: RecordData, user?: TestUser, query = '') => {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (user) headers.set('authorization', `Bearer ${user.token}`)

  const response = await POST(
    new Request(`https://example.com/api/ads${query ? `?${query}` : ''}`, {
      body: JSON.stringify(data),
      headers,
      method: 'POST',
    }),
  )
  const body = asRecord(await response.json())

  if (response.status === 201) {
    const id = createdID(body)
    if (id !== undefined) adIDs.push(id)
  }

  return { body, response }
}

const expectBadAd = async (
  name: string,
  data: RecordData,
  user: TestUser = editorUser,
  expected?: { field: string; message: unknown },
) => {
  const { body, response } = await postAd(data, user)
  const details = body.details
  const payloadErrors = body.errors

  expect(response.status).toBe(400)
  expect(typeof body.error).toBe('string')
  expect(body.error).toContain('Invalid ad data:')
  expect(Array.isArray(details)).toBe(true)
  expect((details as unknown[]).length).toBeGreaterThan(0)
  expect(Array.isArray(payloadErrors)).toBe(true)
  expect(asRecord((payloadErrors as unknown[])[0]).message).toBe(body.error)

  for (const detail of details as Array<RecordData>) {
    expect(typeof detail.field).toBe('string')
    expect(typeof detail.message).toBe('string')
    expect((detail.message as string).length).toBeGreaterThan(0)
    expect(body.error).toContain(`${detail.field}: ${detail.message}`)
    expect(asRecord((payloadErrors as unknown[])[0]).data).toEqual(
      expect.objectContaining({
        errors: expect.arrayContaining([
          expect.objectContaining({
            message: `${detail.field}: ${detail.message}`,
            path: detail.field,
          }),
        ]),
      }),
    )
  }

  if (expected) {
    expect(details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: expected.field, message: expected.message }),
      ]),
    )
  }

  expect(response.headers.get('cache-control')).toBe('no-store')

  const found = await payload.find({
    collection: 'ads',
    limit: 1,
    where: { internalName: { equals: name } },
  })
  expect(found.totalDocs).toBe(0)
}

beforeAll(async () => {
  const payloadConfig = await config
  payload = (await getPayload({ config: payloadConfig })) as unknown as LocalPayload

  const advertiser = await payload.create({
    collection: 'advertisers',
    data: {
      contact: 'private@example.com',
      name: `Ads create advertiser ${RUN}`,
      notes: 'SECRET-ADVERTISER-NOTES',
    },
  })
  advertiserID = advertiser.id

  // in-article-1 asks for a 6:5 image at least 600px wide.
  validCreativeID = (await createMedia(VALID_MEDIA_NAME, 600, 500)).id
  wrongSizeCreativeID = (await createMedia(WRONG_SIZE_MEDIA_NAME, 800, 600)).id
  scaledCreativeID = (await createMedia(SCALED_MEDIA_NAME, 900, 750)).id
  tooSmallCreativeID = (await createMedia(TOO_SMALL_MEDIA_NAME, 500, 417)).id
  oversizedCreativeID = (await createMedia(OVERSIZED_MEDIA_NAME, 600, 500, undefined, true)).id
  topDesktopCreativeID = (await createMedia(TOP_DESKTOP_MEDIA_NAME, 1456, 180)).id
  topMobileCreativeID = (await createMedia(TOP_MOBILE_MEDIA_NAME, 640, 200)).id
  bottomBarCreativeID = (await createMedia(BOTTOM_BAR_MEDIA_NAME, 640, 100)).id
  arabicOnlyCreativeID = (
    await createMedia(`ads-create-ar-alt-${RUN}.png`, 600, 500, { ar: 'إعلان عربي فقط' })
  ).id
  frenchOnlyCreativeID = (
    await createMedia(`ads-create-fr-alt-${RUN}.png`, 600, 500, { fr: 'Publicité française' })
  ).id

  adminUser = await createUser('admin', 'admin')
  editorUser = await createUser('editor', 'editor')
}, 120_000)

afterEach(async () => {
  await deleteIDs('ads', adIDs)
  adIDs = []
})

afterAll(async () => {
  await deleteIDs('ads', adIDs)
  await deleteIDs('media', mediaIDs)
  await deleteIDs('advertisers', definedIDs([advertiserID]))
  await deleteIDs('users', userIDs)
  await deleteIDs('authors', authorIDs)
  adIDs = []
})

describe('ad creation through the real /api/ads POST route', () => {
  it('lets an admin create an ad and persists it', async () => {
    const name = nameFor('admin-success')
    const { body, response } = await postAd(adData(name), adminUser)

    expect(response.status).toBe(201)
    expect(body.doc).toMatchObject({ id: expect.anything(), internalName: name })
    expect(response.headers.get('cache-control')).toBe('no-store')

    const id = createdID(body)
    expect(id).toBeDefined()

    const stored = await payload.findByID({ collection: 'ads', id: id as ID })
    expect(stored.internalName).toBe(name)
    expect(asRecord(stored.identity)).toMatchObject({ slot: SLOT, status: 'active' })
    expect(relationID(asRecord(asRecord(stored.identity).advertiser))).toBe(advertiserID)
  })

  it('lets an editor create an ad and persists it', async () => {
    const name = nameFor('editor-success')
    const { body, response } = await postAd(adData(name), editorUser)

    expect(response.status).toBe(201)

    const id = createdID(body)
    expect(id).toBeDefined()

    const stored = await payload.findByID({ collection: 'ads', id: id as ID })
    expect(stored.internalName).toBe(name)
    expect(asRecord(stored.delivery).destinationUrl).toBe('https://example.com/offers')
  })

  it('creates an ad with an Arabic-only creative and Arabic label', async () => {
    const name = nameFor('arabic-only')
    const creatives = {
      desktopCreative: arabicOnlyCreativeID,
      mobileCreative: arabicOnlyCreativeID,
    }
    const { body, response } = await postAd(
      adData(name, {
        creatives,
        delivery: { labelText: 'إعلان عربي' },
      }),
      editorUser,
      'locale=ar',
    )

    expect(response.status).toBe(201)

    const id = createdID(body)
    expect(id).toBeDefined()

    const stored = await payload.findByID({ collection: 'ads', id: id as ID, locale: 'all' })
    expect(asRecord(asRecord(stored.delivery).labelText).ar).toBe('إعلان عربي')

    const media = await payload.findByID({
      collection: 'media',
      id: arabicOnlyCreativeID as ID,
      locale: 'all',
    })
    expect(asRecord(media.alt)).toMatchObject({ ar: 'إعلان عربي فقط' })
    expect(asRecord(media.alt).fr).toBeUndefined()
  })

  it('creates an ad with a French-only creative and French label', async () => {
    const name = nameFor('french-only')
    const creatives = {
      desktopCreative: frenchOnlyCreativeID,
      mobileCreative: frenchOnlyCreativeID,
    }
    const { body, response } = await postAd(
      adData(name, {
        creatives,
        delivery: { labelText: 'Publicité française' },
      }),
      editorUser,
      'locale=fr',
    )

    expect(response.status).toBe(201)

    const id = createdID(body)
    expect(id).toBeDefined()

    const stored = await payload.findByID({ collection: 'ads', id: id as ID, locale: 'all' })
    expect(asRecord(asRecord(stored.delivery).labelText).fr).toBe('Publicité française')

    const media = await payload.findByID({
      collection: 'media',
      id: frenchOnlyCreativeID as ID,
      locale: 'all',
    })
    expect(asRecord(media.alt)).toMatchObject({ fr: 'Publicité française' })
    expect(asRecord(media.alt).ar).toBeUndefined()
  })

  it('accepts the admin dashboard multipart request with a cookie session', async () => {
    const name = nameFor('admin-multipart')
    const form = new FormData()
    form.set('_payload', JSON.stringify(adData(name)))

    const response = await POST(
      new Request('https://example.com/api/ads', {
        body: form,
        headers: {
          cookie: `payload-token=${adminUser.token}`,
          origin: 'https://example.com',
        },
        method: 'POST',
      }),
    )
    const body = asRecord(await response.json())
    const id = createdID(body)
    if (response.status === 201 && id !== undefined) adIDs.push(id)

    expect(response.status).toBe(201)
    expect(Object.keys(body)).toEqual(['doc'])

    const stored = await payload.findByID({ collection: 'ads', id: id as ID })
    expect(stored.internalName).toBe(name)
  })

  it('rejects anonymous and invalid-token callers without creating ads', async () => {
    const anonymousName = nameFor('anonymous')
    const forgedName = nameFor('forged-token')

    const anonymous = await postAd(adData(anonymousName))
    const forged = await postAd(adData(forgedName), { ...adminUser, token: 'not.a.jwt' })

    expect(anonymous.response.status).toBe(401)
    expect(anonymous.body).toEqual({ error: 'Unauthorized.' })
    expect(forged.response.status).toBe(401)
    expect(forged.body).toEqual({ error: 'Unauthorized.' })

    const found = await payload.find({
      collection: 'ads',
      where: { internalName: { in: [anonymousName, forgedName] } },
    })
    expect(found.totalDocs).toBe(0)
  })

  it('returns the created ad to Payload admin without advertiser private fields', async () => {
    const internalName = 'Visible internal name'
    const label = 'Custom label'
    const { body, response } = await postAd(
      adData(nameFor('response-shape'), {
        delivery: { labelText: label },
        internalName,
      }),
      editorUser,
    )

    expect(response.status).toBe(201)
    expect(Object.keys(body)).toEqual(['doc'])
    expect(body.doc).toMatchObject({
      delivery: { labelText: label },
      internalName,
    })

    const serialized = JSON.stringify(body)
    expect(serialized).not.toContain('private@example.com')
    expect(serialized).not.toContain('SECRET-ADVERTISER-NOTES')
  })

  it('rejects a non-HTTPS destination even for an admin', async () => {
    const name = nameFor('http-destination')

    await expectBadAd(
      name,
      adData(name, { delivery: { destinationUrl: 'http://example.com/offers' } }),
      adminUser,
      { field: 'delivery.destinationUrl', message: 'Destination URL must use HTTPS.' },
    )
  })

  it('rejects an end date that is not after the start date', async () => {
    const name = nameFor('bad-date-order')

    await expectBadAd(
      name,
      adData(name, {
        delivery: {
          endDate: new Date(Date.now() - DAY).toISOString(),
          startDate: new Date(Date.now()).toISOString(),
        },
      }),
      editorUser,
      { field: 'delivery.endDate', message: 'End date must be after start date.' },
    )
  })

  it('rejects zero and fractional weights', async () => {
    for (const [index, weight] of [0, 1.5].entries()) {
      const name = nameFor(`bad-weight-${index}`)

      await expectBadAd(name, adData(name, { delivery: { weight } }), editorUser, {
        field: 'delivery.weight',
        message: 'Weight must be a positive integer.',
      })
    }
  })

  it('rejects an unknown slot', async () => {
    const name = nameFor('unknown-slot')

    await expectBadAd(name, adData(name, { identity: { slot: 'not-a-real-slot' } }), editorUser, {
      field: 'identity.slot',
      message: 'Choose a valid ad slot.',
    })
  })

  it('rejects a missing internal name', async () => {
    const name = nameFor('missing-name')
    const data: RecordData = adData(name)
    delete data.internalName

    await expectBadAd(name, data)
  })

  it('rejects a missing advertiser relation', async () => {
    const name = nameFor('missing-advertiser')

    await expectBadAd(name, adData(name, { identity: { advertiser: undefined } }))
  })

  it('rejects a creative that is the wrong ratio for the slot', async () => {
    const name = nameFor('wrong-creative-ratio')

    await expectBadAd(
      name,
      adData(name, {
        creatives: {
          desktopCreative: wrongSizeCreativeID,
          mobileCreative: wrongSizeCreativeID,
        },
      }),
      editorUser,
      {
        field: 'creatives.desktopCreative',
        message: expect.stringContaining('needs a 6:5 image'),
      },
    )
  })

  it('rejects a correctly shaped creative below the minimum width', async () => {
    const name = nameFor('too-small-creative')

    await expectBadAd(
      name,
      adData(name, {
        creatives: {
          desktopCreative: tooSmallCreativeID,
          mobileCreative: tooSmallCreativeID,
        },
      }),
    )
  })

  it('accepts a higher-resolution creative with the same ratio', async () => {
    const name = nameFor('scaled-creative')
    const { response } = await postAd(
      adData(name, {
        creatives: {
          desktopCreative: scaledCreativeID,
          mobileCreative: scaledCreativeID,
        },
      }),
      editorUser,
    )

    expect(response.status).toBe(201)
  })

  it('does not require a duplicate mobile creative for a same-shape slot', async () => {
    const name = nameFor('one-creative')
    const { response } = await postAd(
      adData(name, {
        creatives: {
          desktopCreative: validCreativeID,
          mobileCreative: undefined,
        },
      }),
      editorUser,
    )

    expect(response.status).toBe(201)
  })

  it('rejects a creative above the banner weight cap', async () => {
    const name = nameFor('oversized-creative')

    await expectBadAd(
      name,
      adData(name, {
        creatives: {
          desktopCreative: oversizedCreativeID,
          mobileCreative: oversizedCreativeID,
        },
      }),
    )
  })

  it('requires both creatives when the slot shapes differ', async () => {
    const missingMobile = nameFor('top-banner-missing-mobile')

    await expectBadAd(
      missingMobile,
      adData(missingMobile, {
        creatives: {
          desktopCreative: topDesktopCreativeID,
          mobileCreative: undefined,
        },
        identity: { advertiser: advertiserID, slot: 'top-banner', status: 'active' },
      }),
    )

    const complete = nameFor('top-banner-complete')
    const { response } = await postAd(
      adData(complete, {
        creatives: {
          desktopCreative: topDesktopCreativeID,
          mobileCreative: topMobileCreativeID,
        },
        identity: { advertiser: advertiserID, slot: 'top-banner', status: 'active' },
      }),
      editorUser,
    )

    expect(response.status).toBe(201)
  })

  it('requires only the mobile creative for a mobile-only slot', async () => {
    const name = nameFor('mobile-bottom-bar')
    const { response } = await postAd(
      adData(name, {
        creatives: {
          desktopCreative: undefined,
          mobileCreative: bottomBarCreativeID,
        },
        identity: { advertiser: advertiserID, slot: 'mobile-bottom-bar', status: 'active' },
      }),
      editorUser,
    )

    expect(response.status).toBe(201)
  })
})
