// @vitest-environment node

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { getPayload } from 'payload'
import sharp from 'sharp'

import config from '@/payload.config'
import { SLOT } from './fixtures'
import { getEligibleAds } from '@/features/ads/lib/adDelivery'

type ID = number | string

type LocalPayload = {
  create: (args: Record<string, unknown>) => Promise<{ id: ID }>
  delete: (args: Record<string, unknown>) => Promise<unknown>
  update: (args: Record<string, unknown>) => Promise<unknown>
}

const NOW = new Date('2026-06-15T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

let payload: LocalPayload
let advertiserID: ID | undefined
let categoryID: ID | undefined
let otherCategoryID: ID | undefined
let mediaID: ID | undefined
let frenchOnlyMediaID: ID | undefined
let adIDs: ID[] = []

const delivery = (overrides: Record<string, unknown> = {}) => ({
  destinationUrl: 'https://example.com/offers',
  endDate: new Date(NOW.getTime() + DAY).toISOString(),
  labelText: 'إعلان',
  startDate: new Date(NOW.getTime() - DAY).toISOString(),
  weight: 1,
  ...overrides,
})

type AdOverrides = {
  delivery?: Record<string, unknown>
  identity?: Record<string, unknown>
  targeting?: Record<string, unknown>
  [key: string]: unknown
}

const createAd = async (overrides: AdOverrides = {}) => {
  const { delivery: deliveryOverrides, ...rest } = overrides

  const created = await payload.create({
    collection: 'ads',
    data: {
      creatives: { desktopCreative: mediaID, mobileCreative: mediaID },
      delivery: delivery(deliveryOverrides),
      identity: { advertiser: advertiserID as ID, slot: SLOT, status: 'active' },
      internalName: `Delivery test ${adIDs.length + 1}`,
      ...rest,
    },
  })

  adIDs.push(created.id)

  return created
}

const eligibleIDs = async (input: Record<string, unknown> = {}) => {
  const ads = await getEligibleAds(
    { locale: 'ar', slot: SLOT, ...input },
    { now: NOW, payload: payload as never },
  )

  return ads.map((ad: { id: ID }) => ad.id)
}

beforeAll(async () => {
  const payloadConfig = await config
  payload = (await getPayload({ config: payloadConfig })) as unknown as LocalPayload

  // A previous failed run can leave fixtures behind; the slugs are unique.
  await payload.delete({
    collection: 'categories',
    where: { slug: { in: ['delivery-economy', 'delivery-culture'] } },
  })
  await payload.delete({
    collection: 'advertisers',
    where: { name: { equals: 'Delivery test advertiser' } },
  })
  await payload.delete({
    collection: 'media',
    where: { filename: { equals: 'delivery-ad.png' } },
  })
  await payload.delete({
    collection: 'media',
    where: { filename: { equals: 'delivery-ad-french-only.png' } },
  })

  const advertiser = await payload.create({
    collection: 'advertisers',
    data: { name: 'Delivery test advertiser' },
  })
  advertiserID = advertiser.id

  const category = await payload.create({
    collection: 'categories',
    data: { slug: 'delivery-economy', title: 'Delivery economy' },
  })
  categoryID = category.id

  const otherCategory = await payload.create({
    collection: 'categories',
    data: { slug: 'delivery-culture', title: 'Delivery culture' },
  })
  otherCategoryID = otherCategory.id

  const creative = await sharp({
    create: { width: 600, height: 500, channels: 3, background: '#ffffff' },
  })
    .png()
    .toBuffer()

  const media = await payload.create({
    collection: 'media',
    data: { alt: 'صورة إعلان' },
    file: {
      data: creative,
      mimetype: 'image/png',
      name: 'delivery-ad.png',
      size: creative.length,
    },
    locale: 'ar',
  })
  await payload.update({
    collection: 'media',
    data: { alt: 'Ad creative' },
    id: media.id,
    locale: 'fr',
  })
  mediaID = media.id

  const frenchOnly = await payload.create({
    collection: 'media',
    data: { alt: 'French only ad' },
    file: {
      data: creative,
      mimetype: 'image/png',
      name: 'delivery-ad-french-only.png',
      size: creative.length,
    },
    locale: 'fr',
  })
  frenchOnlyMediaID = frenchOnly.id
}, 60_000)

afterEach(async () => {
  for (const id of adIDs) {
    await payload.delete({ collection: 'ads', id })
  }
  adIDs = []
})

afterAll(async () => {
  if (mediaID !== undefined) await payload.delete({ collection: 'media', id: mediaID })
  if (frenchOnlyMediaID !== undefined) {
    await payload.delete({ collection: 'media', id: frenchOnlyMediaID })
  }
  if (categoryID !== undefined) await payload.delete({ collection: 'categories', id: categoryID })
  if (otherCategoryID !== undefined) {
    await payload.delete({ collection: 'categories', id: otherCategoryID })
  }
  if (advertiserID !== undefined) {
    await payload.delete({ collection: 'advertisers', id: advertiserID })
  }
})

describe('eligible ad query on a migrated database', () => {
  it('returns an active ad running today', async () => {
    const active = await createAd()

    expect(await eligibleIDs()).toContain(active.id)
  })

  it('delivers an ad with only one creative when the slot shape is shared', async () => {
    const single = await createAd({ creatives: { desktopCreative: mediaID, mobileCreative: undefined } })

    expect(await eligibleIDs()).toContain(single.id)
  })

  it('delivers an ad whose creative alt text exists only in another locale', async () => {
    const frenchOnly = await createAd({
      creatives: {
        desktopCreative: frenchOnlyMediaID,
        mobileCreative: frenchOnlyMediaID,
      },
    })

    const ads = await getEligibleAds(
      { locale: 'ar', slot: SLOT },
      { now: NOW, payload: payload as never },
    )
    const delivered = ads.find((ad) => ad.id === frenchOnly.id)

    expect(delivered).toBeDefined()
    expect(delivered).toMatchObject({
      desktopAlt: 'French only ad',
      mobileAlt: 'French only ad',
    })
  })

  it('excludes draft and paused ads', async () => {
    const draft = await createAd({
      identity: { advertiser: advertiserID, slot: SLOT, status: 'draft' },
    })
    const paused = await createAd({
      identity: { advertiser: advertiserID, slot: SLOT, status: 'paused' },
    })

    const ids = await eligibleIDs()

    expect(ids).not.toContain(draft.id)
    expect(ids).not.toContain(paused.id)
  })

  it('excludes ads assigned to another slot', async () => {
    const other = await createAd({
      identity: { advertiser: advertiserID, slot: 'sidebar', status: 'active' },
    })

    expect(await eligibleIDs()).not.toContain(other.id)
  })

  it('excludes ads before their start date and after their end date', async () => {
    const future = await createAd({
      delivery: delivery({
        endDate: new Date(NOW.getTime() + 2 * DAY).toISOString(),
        startDate: new Date(NOW.getTime() + DAY).toISOString(),
      }),
    })
    const past = await createAd({
      delivery: delivery({
        endDate: new Date(NOW.getTime() - DAY).toISOString(),
        startDate: new Date(NOW.getTime() - 2 * DAY).toISOString(),
      }),
    })

    const ids = await eligibleIDs()

    expect(ids).not.toContain(future.id)
    expect(ids).not.toContain(past.id)
  })

  it('includes ads whose start or end date is today', async () => {
    const startingToday = await createAd({
      delivery: delivery({ startDate: NOW.toISOString() }),
    })
    const endingToday = await createAd({
      delivery: delivery({ endDate: NOW.toISOString() }),
    })

    const ids = await eligibleIDs()

    expect(ids).toEqual(expect.arrayContaining([startingToday.id, endingToday.id]))
  })

  it('keeps category-targeted ads off pages without a category', async () => {
    const general = await createAd()
    const targeted = await createAd({ targeting: { categories: [categoryID] } })

    expect(await eligibleIDs()).toContain(general.id)
    expect(await eligibleIDs()).not.toContain(targeted.id)
  })

  it('includes untargeted and category-matched ads on a category page', async () => {
    const general = await createAd()
    const targeted = await createAd({ targeting: { categories: [categoryID] } })
    const otherCategory = await createAd({ targeting: { categories: [otherCategoryID] } })

    const ids = await eligibleIDs({ category: 'delivery-economy' })

    expect(ids).toEqual(expect.arrayContaining([general.id, targeted.id]))
    expect(ids).not.toContain(otherCategory.id)
  })

  it('excludes ads targeted to another locale', async () => {
    const ar = await createAd({ targeting: { locale: 'ar' } })
    const fr = await createAd({ targeting: { locale: 'fr' } })

    const ids = await eligibleIDs()

    expect(ids).toContain(ar.id)
    expect(ids).not.toContain(fr.id)
  })
})
