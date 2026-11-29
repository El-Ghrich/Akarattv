import { describe, expect, it } from 'vitest'

import { adSlots } from '@/features/ads/content/adsRegistry'
import {
  validateCreativeAlt,
  validateCreativeFile,
  validateCreativeSize,
} from '@/features/ads/lib/adCreativeValidation'

describe('validateCreativeSize', () => {
  it('accepts the baseline 2x size', () => {
    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 180,
        slot: adSlots['top-banner'],
        width: 1456,
      }),
    ).toBe(true)

    expect(
      validateCreativeSize({
        breakpoint: 'mobile',
        height: 200,
        slot: adSlots['top-banner'],
        width: 640,
      }),
    ).toBe(true)
  })

  it('accepts higher-resolution creatives with the same ratio', () => {
    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 750,
        slot: adSlots['in-article-1'],
        width: 900,
      }),
    ).toBe(true)

    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 360,
        slot: adSlots['top-banner'],
        width: 2912,
      }),
    ).toBe(true)
  })

  it('accepts ratios within the 2% tolerance', () => {
    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 496,
        slot: adSlots['in-article-1'],
        width: 600,
      }),
    ).toBe(true)
  })

  it('rejects ratios outside the tolerance with actionable copy', () => {
    const result = validateCreativeSize({
      breakpoint: 'desktop',
      height: 600,
      slot: adSlots['in-article-1'],
      width: 800,
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('6:5')
    expect(String(result)).toContain('800×600')
  })

  it('rejects creatives below the minimum width', () => {
    const result = validateCreativeSize({
      breakpoint: 'desktop',
      height: 417,
      slot: adSlots['in-article-1'],
      width: 500,
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('600px')
    expect(String(result)).toContain('500')
  })

  it('ignores a hidden breakpoint', () => {
    expect(
      validateCreativeSize({
        breakpoint: 'mobile',
        height: 1,
        slot: adSlots.sidebar,
        width: 1,
      }),
    ).toBe(true)

    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 1,
        slot: adSlots['mobile-bottom-bar'],
        width: 1,
      }),
    ).toBe(true)
  })

  it('names the slot and breakpoint in the error', () => {
    const result = String(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 180,
        slot: adSlots['top-banner'],
        width: 728,
      }),
    )

    expect(result).toMatch(/top banner/i)
    expect(result).toMatch(/desktop/i)
  })

  it('rejects missing or non-numeric dimensions', () => {
    for (const dimensions of [
      { height: undefined, width: 1456 },
      { height: 180, width: undefined },
      { height: NaN, width: 1456 },
      { height: 180, width: '1456' },
    ]) {
      expect(
        typeof validateCreativeSize({
          ...dimensions,
          breakpoint: 'desktop',
          slot: adSlots['top-banner'],
        }),
      ).toBe('string')
    }
  })
})

describe('validateCreativeFile', () => {
  it('accepts raster creatives under the banner cap', () => {
    for (const mimeType of ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']) {
      expect(
        validateCreativeFile({
          breakpoint: 'desktop',
          filesize: 499 * 1024,
          mimeType,
          slot: adSlots['in-article-1'],
        }),
      ).toBe(true)
    }
  })

  it('accepts a popup creative up to the higher cap', () => {
    expect(
      validateCreativeFile({
        breakpoint: 'desktop',
        filesize: 1024 * 1024,
        mimeType: 'image/gif',
        slot: adSlots.popup,
      }),
    ).toBe(true)
  })

  it('rejects files above the banner cap', () => {
    const result = validateCreativeFile({
      breakpoint: 'desktop',
      filesize: 501 * 1024,
      mimeType: 'image/png',
      slot: adSlots['in-article-1'],
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('500 KB')
  })

  it('rejects files above the popup cap', () => {
    const result = validateCreativeFile({
      breakpoint: 'desktop',
      filesize: 1025 * 1024,
      mimeType: 'image/gif',
      slot: adSlots.popup,
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('1 MB')
  })

  it('rejects svg and ignores unknown metadata', () => {
    expect(
      typeof validateCreativeFile({
        breakpoint: 'desktop',
        filesize: 1000,
        mimeType: 'image/svg+xml',
        slot: adSlots['in-article-1'],
      }),
    ).toBe('string')

    expect(
      validateCreativeFile({
        breakpoint: 'desktop',
        slot: adSlots['in-article-1'],
      }),
    ).toBe(true)
  })
})

describe('validateCreativeAlt', () => {
  it('accepts non-empty alt text in both site locales', () => {
    expect(validateCreativeAlt({ ar: 'إعلان', fr: 'Publicité' })).toBe(true)
  })

  it('accepts a creative with only one populated locale', () => {
    for (const alt of [
      { ar: 'إعلان' },
      { fr: 'Publicité' },
      { ar: 'إعلان', fr: '' },
      { ar: '   ', fr: 'Publicité' },
    ]) {
      expect(validateCreativeAlt(alt)).toBe(true)
    }
  })

  it('rejects alt text that is blank in every locale', () => {
    for (const alt of [{}, { ar: '', fr: '' }, { ar: '   ', fr: '  ' }]) {
      expect(typeof validateCreativeAlt(alt)).toBe('string')
    }
  })

  it('rejects a non-localized alt value', () => {
    for (const alt of ['إعلان', 42, null, undefined]) {
      expect(typeof validateCreativeAlt(alt)).toBe('string')
    }
  })

  it('returns a message that mentions alt text', () => {
    expect(String(validateCreativeAlt({ ar: '', fr: '' })).toLowerCase()).toContain('alt')
  })
})
