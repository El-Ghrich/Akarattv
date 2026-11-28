import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { adSlots } from '@/features/ads/content/adsRegistry'
import {
  creativeRequirements,
  slotHelpText,
  type CreativeRequirement,
} from '@/features/ads/lib/adCreativeRequirements'

const size = (requirement: CreativeRequirement | null) => {
  if (!requirement) throw new Error('Expected a creative requirement')
  return { height: requirement.height, width: requirement.width }
}

describe('creativeRequirements', () => {
  it('derives upload sizes at twice the display size', () => {
    expect(creativeRequirements(adSlots['top-banner'])).toEqual({
      desktop: { height: 180, width: 1940 },
      mobile: { height: 200, width: 640 },
    })

    expect(creativeRequirements(adSlots['in-article-1'])).toEqual({
      desktop: { height: 500, width: 600 },
      mobile: { height: 500, width: 600 },
    })

    expect(creativeRequirements(adSlots['home-between-sections'])).toEqual({
      desktop: { height: 500, width: 1940 },
      mobile: { height: 200, width: 640 },
    })
  })

  it('matches the registry minUploadWidth instead of guessing a width', () => {
    for (const slot of Object.values(adSlots)) {
      const desktop = creativeRequirements(slot).desktop
      const mobile = creativeRequirements(slot).mobile

      if (!desktop) {
        expect(slot.display.desktop).toBe('hidden')
      } else {
        expect(size(desktop).width).toBe(slot.minUploadWidth)
      }

      if (mobile) expect(size(mobile).width).toBeLessThanOrEqual(slot.minUploadWidth)
    }
  })

  it('reports hidden breakpoints as null', () => {
    expect(creativeRequirements(adSlots.sidebar).mobile).toBeNull()
    expect(creativeRequirements(adSlots['mobile-bottom-bar']).desktop).toBeNull()
  })

  it('keeps the popup aspect ratio', () => {
    const requirement = creativeRequirements(adSlots.popup).desktop

    expect(size(requirement)).toEqual({ height: 1000, width: 800 })
    expect(requirement?.aspectRatio).toBe('4 / 5')
  })

  it('uses the supplied slot definition rather than a hardcoded key', () => {
    const fakeSlot = {
      ...adSlots['in-article-1'],
      key: 'temp-slot',
      display: {
        desktop: { height: 37, width: 91 },
        mobile: 'hidden' as const,
      },
      minUploadWidth: 182,
    }

    const requirements = creativeRequirements(fakeSlot)

    expect(size(requirements.desktop)).toEqual({ height: 74, width: 182 })
    expect(requirements.mobile).toBeNull()
  })
})

describe('slotHelpText', () => {
  it('shows the required upload sizes and placement region', () => {
    const help = slotHelpText(adSlots['top-banner'])

    expect(help).toContain('1940')
    expect(help).toContain('180')
    expect(help).toContain('640')
    expect(help).toContain('200')
    expect(help).toContain('layout-after-header')
  })

  it('says which breakpoint is hidden', () => {
    const sidebar = slotHelpText(adSlots.sidebar)
    const mobileBar = slotHelpText(adSlots['mobile-bottom-bar'])

    expect(sidebar).toMatch(/mobile/i)
    expect(sidebar).toMatch(/hidden/i)
    expect(mobileBar).toMatch(/desktop/i)
    expect(mobileBar).toMatch(/hidden/i)
  })

  it('includes the aspect ratio for popup', () => {
    expect(slotHelpText(adSlots.popup)).toContain('4 / 5')
  })
})

describe('empty slot collapse', () => {
  const css = readFileSync(
    resolve(process.cwd(), 'src/features/ads/styles/ad-slots.css'),
    'utf8',
  )

  it('collapses every empty slot, including the top banner', () => {
    expect(adSlots['top-banner'].collapseStrategy).toBe('render-only-if-known')
    expect(css).toContain(".ad-slot:has(.ad-delivery[data-ad-state='empty'])")
    expect(css).not.toContain(':not([data-collapse-strategy=')
  })
})
