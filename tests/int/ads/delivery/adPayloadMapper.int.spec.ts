import { describe, expect, it } from 'vitest'

import { toPublicAd } from '@/features/ads/lib/adPayloadMapper'

const doc = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  advertiser: { contact: 'private@example.com', name: 'Secret advertiser' },
  creatives: {
    desktopCreative: {
      alt: { ar: 'إعلان سطح المكتب', fr: 'Desktop ad' },
      height: 600,
      url: 'https://cdn.example.com/desktop.webp',
      width: 1200,
    },
    mobileCreative: {
      alt: { ar: 'إعلان الجوال', fr: 'Mobile ad' },
      height: 600,
      url: 'https://cdn.example.com/mobile.webp',
      width: 600,
    },
  },
  delivery: {
    destinationUrl: 'https://example.com/offers',
    labelText: { ar: 'إعلان', fr: 'Publicité' },
    weight: 3,
  },
  id: 42,
  internalName: 'SECRET-INTERNAL-NAME',
  notes: 'SECRET-NOTES',
  targeting: { locale: 'ar', regions: [1] },
  ...overrides,
})

describe('public ad mapping', () => {
  it('returns only the fields the client needs', () => {
    expect(toPublicAd(doc(), 'ar')).toEqual({
      id: 42,
      desktopAlt: 'إعلان سطح المكتب',
      desktopImageUrl: 'https://cdn.example.com/desktop.webp',
      label: 'إعلان',
      link: 'https://example.com/offers',
      mobileAlt: 'إعلان الجوال',
      mobileImageUrl: 'https://cdn.example.com/mobile.webp',
      weight: 3,
    })
  })

  it('allows a desktop-only slot creative', () => {
    const single = doc({
      creatives: {
        desktopCreative: {
          alt: { ar: 'إعلان سطح المكتب' },
          url: 'https://cdn.example.com/desktop.webp',
        },
      },
    })

    expect(toPublicAd(single, 'ar')).toEqual({
      id: 42,
      desktopAlt: 'إعلان سطح المكتب',
      desktopImageUrl: 'https://cdn.example.com/desktop.webp',
      label: 'إعلان',
      link: 'https://example.com/offers',
      weight: 3,
    })
  })

  it('allows a mobile-only slot creative', () => {
    const single = doc({
      creatives: {
        mobileCreative: {
          alt: { fr: 'Publicité mobile' },
          url: 'https://cdn.example.com/mobile.webp',
        },
      },
    })

    expect(toPublicAd(single, 'fr')).toEqual({
      id: 42,
      label: 'Publicité',
      link: 'https://example.com/offers',
      mobileAlt: 'Publicité mobile',
      mobileImageUrl: 'https://cdn.example.com/mobile.webp',
      weight: 3,
    })
  })

  it('uses the requested locale for label and alt text', () => {
    expect(toPublicAd(doc(), 'fr')).toMatchObject({
      desktopAlt: 'Desktop ad',
      label: 'Publicité',
      mobileAlt: 'Mobile ad',
    })
  })

  it('falls back to an available locale when the requested label is missing', () => {
    const partial = doc({
      delivery: {
        destinationUrl: 'https://example.com/offers',
        labelText: { fr: 'Publicité' },
        weight: 1,
      },
    })

    expect(toPublicAd(partial, 'ar')?.label).toBe('Publicité')
  })

  it('falls back to an available locale when requested alt text is missing', () => {
    const frenchOnly = doc({
      creatives: {
        desktopCreative: {
          alt: { fr: 'Desktop ad' },
          url: 'https://cdn.example.com/desktop.webp',
        },
        mobileCreative: {
          alt: { fr: 'Mobile ad' },
          url: 'https://cdn.example.com/mobile.webp',
        },
      },
    })

    expect(toPublicAd(frenchOnly, 'ar')).toMatchObject({
      desktopAlt: 'Desktop ad',
      mobileAlt: 'Mobile ad',
    })
  })

  it('uses a single available alt locale for the matching request', () => {
    const arabicOnly = doc({
      creatives: {
        desktopCreative: {
          alt: { ar: 'إعلان سطح المكتب' },
          url: 'https://cdn.example.com/desktop.webp',
        },
        mobileCreative: {
          alt: { ar: 'إعلان الجوال' },
          url: 'https://cdn.example.com/mobile.webp',
        },
      },
      delivery: {
        destinationUrl: 'https://example.com/offers',
        labelText: { ar: 'إعلان' },
        weight: 1,
      },
    })

    expect(toPublicAd(arabicOnly, 'ar')).toMatchObject({
      desktopAlt: 'إعلان سطح المكتب',
      label: 'إعلان',
      mobileAlt: 'إعلان الجوال',
    })
  })

  it('never exposes internal names, notes, advertiser contact or targeting', () => {
    const serialized = JSON.stringify(toPublicAd(doc(), 'ar'))

    for (const secret of [
      'SECRET-INTERNAL-NAME',
      'SECRET-NOTES',
      'private@example.com',
      'Secret advertiser',
      'targeting',
    ]) {
      expect(serialized).not.toContain(secret)
    }
  })

  it('rejects unpopulated creatives', () => {
    const unpopulated = doc({
      creatives: { desktopCreative: 12, mobileCreative: 13 },
    })

    expect(toPublicAd(unpopulated, 'ar')).toBe(null)
  })

  it('rejects a missing or non-HTTPS destination defensively', () => {
    const http = doc({
      delivery: {
        destinationUrl: 'http://example.com/offers',
        labelText: { ar: 'إعلان', fr: 'Publicité' },
        weight: 1,
      },
    })

    expect(toPublicAd(http, 'ar')).toBe(null)
  })

  it('rejects a document without any usable creative URL', () => {
    const broken = doc({
      creatives: {
        desktopCreative: { alt: { ar: 'د', fr: 'D' } },
        mobileCreative: { alt: { ar: 'م', fr: 'M' } },
      },
    })

    expect(toPublicAd(broken, 'ar')).toBe(null)
  })
})
