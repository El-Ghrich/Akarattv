import { describe, expect, it } from 'vitest'

import { toAdDocumentInfo } from '@/features/analytics/server/reportData'

describe('toAdDocumentInfo', () => {
  it('maps populated advertiser, delivery dates and status', () => {
    const info = toAdDocumentInfo({
      id: 7,
      internalName: 'Spring campaign',
      identity: {
        advertiser: { id: 10, name: 'Acme' },
        slot: 'sidebar',
        status: 'active',
      },
      delivery: {
        destinationUrl: 'https://example.com',
        endDate: '2026-12-20T00:00:00.000Z',
        startDate: '2026-11-01T00:00:00.000Z',
        weight: 1,
      },
    } as never)

    expect(info).toEqual({
      adId: '7',
      adName: 'Spring campaign',
      advertiserId: '10',
      advertiserName: 'Acme',
      status: 'active',
      slot: 'sidebar',
      startDate: '2026-11-01T00:00:00.000Z',
      endDate: '2026-12-20T00:00:00.000Z',
    })
  })

  it('keeps an unpopulated advertiser id with an unknown name', () => {
    const info = toAdDocumentInfo({
      id: 8,
      internalName: 'Direct id',
      identity: { advertiser: 11, slot: 'popup', status: 'paused' },
      delivery: {
        destinationUrl: 'https://example.com',
        endDate: '2026-12-20T00:00:00.000Z',
        startDate: '2026-11-01T00:00:00.000Z',
        weight: 1,
      },
    } as never)

    expect(info).toMatchObject({ advertiserId: '11', advertiserName: null })
  })

  it('falls back safely when optional delivery fields are missing', () => {
    const info = toAdDocumentInfo({
      id: 9,
      internalName: 'Draft ad',
      identity: { advertiser: 12, slot: 'sidebar', status: 'draft' },
      delivery: { destinationUrl: 'https://example.com', weight: 1 },
    } as never)

    expect(info).toMatchObject({ startDate: null, endDate: null, status: 'draft' })
  })
})
