import { describe, expect, it } from 'vitest'

import { adSlots } from '@/features/ads/content/adsRegistry'
import {
  validateCreativeAlt,
  validateCreativeSize,
} from '@/features/ads/lib/adCreativeValidation'

describe('validateCreativeSize', () => {
  it('accepts the exact required desktop and mobile sizes', () => {
    expect(
      validateCreativeSize({
        breakpoint: 'desktop',
        height: 180,
        slot: adSlots['top-banner'],
        width: 1940,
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

  it('rejects a wrong width', () => {
    const result = validateCreativeSize({
      breakpoint: 'desktop',
      height: 180,
      slot: adSlots['top-banner'],
      width: 1200,
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('1940')
    expect(String(result)).toContain('1200')
  })

  it('rejects a wrong height', () => {
    const result = validateCreativeSize({
      breakpoint: 'mobile',
      height: 500,
      slot: adSlots['top-banner'],
      width: 640,
    })

    expect(typeof result).toBe('string')
    expect(String(result)).toContain('200')
    expect(String(result)).toContain('500')
  })

  it('rejects swapped desktop and mobile creatives', () => {
    const swapped = validateCreativeSize({
      breakpoint: 'desktop',
      height: 200,
      slot: adSlots['top-banner'],
      width: 640,
    })

    expect(typeof swapped).toBe('string')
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
        width: 970,
      }),
    )

    expect(result).toMatch(/top banner/i)
    expect(result).toMatch(/desktop/i)
  })

  it('rejects missing or non-numeric dimensions', () => {
    for (const dimensions of [
      { height: undefined, width: 1940 },
      { height: 180, width: undefined },
      { height: NaN, width: 1940 },
      { height: 180, width: '1940' },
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
