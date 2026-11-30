import { beforeEach, describe, expect, it, vi } from 'vitest'

import { entityKey, findValidEntityKeys } from '@/features/analytics/server/entityCheck'
import type { ValidatedEvent } from '@/features/analytics/types'

const NOW = new Date('2026-11-30T12:00:00.000Z')

const adView: ValidatedEvent = {
  deviceClass: 'desktop',
  entityId: '374',
  entityType: 'ad',
  eventType: 'ad_view',
  locale: 'fr',
  occurredAt: NOW,
  pagePath: '/fr/articles/market',
  referrerType: 'search',
  slot: 'article-end',
}

const find = vi.fn()

const payload = { find } as never

beforeEach(() => {
  vi.clearAllMocks()
})

describe('analytics entity check', () => {
  it('uses two batched queries and only accepts published articles', async () => {
    find.mockImplementation(async ({ collection }: { collection: string }) => ({
      docs: collection === 'ads' ? [{ id: 374 }] : [{ id: 12 }],
    }))

    const valid = await findValidEntityKeys(payload, [
      adView,
      { ...adView, eventType: 'ad_click' },
      { ...adView, entityId: '375' },
      {
        ...adView,
        entityId: '12',
        entityType: 'article',
        eventType: 'article_view',
        slot: null,
      },
    ])

    expect(valid).toEqual(new Set(['ad:374', 'article:12']))
    expect(entityKey(adView)).toBe('ad:374')
    expect(find).toHaveBeenCalledTimes(2)
    expect(find.mock.calls[0]?.[0]).toMatchObject({
      collection: 'ads',
      depth: 0,
      limit: 2,
      overrideAccess: true,
      where: { id: { in: [374, 375] } },
    })
    expect(find.mock.calls[1]?.[0]).toMatchObject({
      collection: 'articles',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      where: {
        and: [{ id: { in: [12] } }, { _status: { equals: 'published' } }],
      },
    })
  })

  it('does not query collections that have no events', async () => {
    await expect(findValidEntityKeys(payload, [])).resolves.toEqual(new Set())

    expect(find).not.toHaveBeenCalled()
  })
})
