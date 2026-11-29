import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { adSlots } from '@/features/ads/content/adsRegistry'
import {
  creativeRequirements,
  requiredBreakpoints,
  slotHelpText,
  type CreativeRequirement,
} from '@/features/ads/lib/adCreativeRequirements'

const size = (requirement: CreativeRequirement | null) => {
  if (!requirement) throw new Error('Expected a creative requirement')
  return { height: requirement.idealHeight, width: requirement.idealWidth }
}

describe('creativeRequirements', () => {
  it('derives ratio and minimum width at twice the display size', () => {
    expect(creativeRequirements(adSlots['top-banner'])).toEqual({
      desktop: { aspectRatio: '364 / 45', idealHeight: 180, idealWidth: 1456, minWidth: 1456 },
      mobile: { aspectRatio: '16 / 5', idealHeight: 200, idealWidth: 640, minWidth: 640 },
    })

    expect(creativeRequirements(adSlots['in-article-1'])).toEqual({
      desktop: { aspectRatio: '6 / 5', idealHeight: 500, idealWidth: 600, minWidth: 600 },
      mobile: { aspectRatio: '6 / 5', idealHeight: 500, idealWidth: 600, minWidth: 600 },
    })

    expect(creativeRequirements(adSlots['home-between-sections'])).toEqual({
      desktop: { aspectRatio: '97 / 25', idealHeight: 500, idealWidth: 1940, minWidth: 1940 },
      mobile: { aspectRatio: '16 / 5', idealHeight: 200, idealWidth: 640, minWidth: 640 },
    })
  })

  it('matches the registry minUploadWidth for desktop creatives', () => {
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
    const desktop = requirements.desktop

    expect(desktop?.minWidth).toBe(182)
    expect(desktop?.idealHeight).toBe(74)
    expect(requirements.mobile).toBeNull()
  })
})

describe('requiredBreakpoints', () => {
  it('requires one creative when both breakpoints have the same shape', () => {
    expect(requiredBreakpoints(adSlots['in-article-1'])).toEqual(['desktop'])
    expect(requiredBreakpoints(adSlots.popup)).toEqual(['desktop'])
  })

  it('requires only the visible breakpoint on hidden breakpoints', () => {
    expect(requiredBreakpoints(adSlots.sidebar)).toEqual(['desktop'])
    expect(requiredBreakpoints(adSlots['mobile-bottom-bar'])).toEqual(['mobile'])
  })

  it('requires both creatives when the breakpoint shapes differ', () => {
    expect(requiredBreakpoints(adSlots['top-banner'])).toEqual(['desktop', 'mobile'])
    expect(requiredBreakpoints(adSlots['article-end'])).toEqual(['desktop', 'mobile'])
  })
})

describe('slotHelpText', () => {
  it('shows ratio, minimum width and placement region', () => {
    const help = slotHelpText(adSlots['top-banner'])

    expect(help).toContain('8.09:1')
    expect(help).toContain('1456px')
    expect(help).toContain('16:5')
    expect(help).toContain('640px')
    expect(help).toContain('layout-after-header')
  })

  it('says which breakpoint is hidden and not required', () => {
    const sidebar = slotHelpText(adSlots.sidebar)
    const mobileBar = slotHelpText(adSlots['mobile-bottom-bar'])

    expect(sidebar).toMatch(/mobile hidden/i)
    expect(sidebar).toMatch(/mobile not required/i)
    expect(mobileBar).toMatch(/desktop hidden/i)
    expect(mobileBar).toMatch(/desktop not required/i)
  })

  it('marks a same-shape slot as needing one creative', () => {
    expect(slotHelpText(adSlots['in-article-1'])).toMatch(/one creative is enough/i)
  })

  it('includes the aspect ratio for popup', () => {
    expect(slotHelpText(adSlots.popup)).toContain('4:5')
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
