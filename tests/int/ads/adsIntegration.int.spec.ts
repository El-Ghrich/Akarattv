import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { getPayload } from 'payload'

import config from '@/payload.config'

type LocalPayload = {
  create: (args: {
    collection: string
    data: Record<string, unknown>
  }) => Promise<{ id: number | string; name?: string }>
  delete: (args: { collection: string; id: number | string }) => Promise<unknown>
  find: (args: { collection: string; limit?: number }) => Promise<{ docs: unknown[] }>
  findByID: (args: {
    collection: string
    id: number | string
  }) => Promise<{ name?: string }>
}

let payload: LocalPayload
let advertiserID: number | string | undefined

beforeAll(async () => {
  const payloadConfig = await config
  payload = (await getPayload({ config: payloadConfig })) as unknown as LocalPayload
}, 30_000)

afterEach(async () => {
  if (advertiserID === undefined) return

  await payload.delete({ collection: 'advertisers', id: advertiserID })
  advertiserID = undefined
})

describe('advertising collections in Payload', () => {
  it('registers both collections in the Payload config', async () => {
    const payloadConfig = await config
    const slugs = (payloadConfig.collections ?? []).map((collection) => collection.slug)

    expect(slugs).toEqual(expect.arrayContaining(['advertisers', 'ads']))
  })

  it('creates and reads an advertiser through the local API', async () => {
    const created = await payload.create({
      collection: 'advertisers',
      data: { contact: 'hello@example.com', name: 'Integration advertiser' },
    })
    advertiserID = created.id

    expect(created.id).toBeDefined()

    const found = await payload.findByID({ collection: 'advertisers', id: created.id })
    expect(found.name).toBe('Integration advertiser')
  })

  it('exposes the ads collection on a migrated database', async () => {
    const ads = await payload.find({ collection: 'ads', limit: 1 })

    expect(Array.isArray(ads.docs)).toBe(true)
  })
})
