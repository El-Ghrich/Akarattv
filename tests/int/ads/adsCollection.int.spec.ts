import { describe, expect, it, vi } from 'vitest'

import { Ads } from '@/collections/Ads'
import { adSlots } from '@/features/ads/content/adsRegistry'
import { buildSlotOptions } from '@/features/ads/lib/adSlotOptions'

type AnyField = {
  admin?: {
    components?: Record<string, unknown>
    disableListFilter?: boolean
  }
  defaultValue?: unknown
  fields?: AnyField[]
  label?: Record<string, string>
  localized?: boolean
  name?: string
  options?: unknown
  relationTo?: string
  required?: boolean
  type?: string
  validate?: (value: unknown, args?: unknown) => unknown | Promise<unknown>
}

type CollectionConfigShape = {
  access?: Record<string, unknown>
  admin?: {
    components?: { views?: { list?: { actions?: unknown[] } } }
    defaultColumns?: string[]
    useAsTitle?: string
  }
  fields: AnyField[]
  hooks?: Record<string, unknown[]>
}

const config = Ads as unknown as CollectionConfigShape

const flatten = (fields: AnyField[]): AnyField[] =>
  fields.flatMap((field) => [field, ...(field.fields ? flatten(field.fields) : [])])

const allFields = flatten(config.fields)
const field = (name: string) => allFields.find((candidate) => candidate.name === name)
const group = (name: string) =>
  config.fields.find((candidate) => candidate.type === 'group' && candidate.name === name)

const resolveOptions = async (options: unknown) =>
  typeof options === 'function' ? (options as () => unknown)() : options

const optionValues = (options: unknown) =>
  (Array.isArray(options) ? options : []).map((option) =>
    typeof option === 'string'
      ? option
      : String((option as { value?: unknown }).value ?? (option as { label?: unknown }).label),
  )

const mediaDoc = (overrides: Record<string, unknown> = {}) => ({
  alt: { ar: 'إعلان', fr: 'Publicité' },
  filesize: 100 * 1024,
  height: 180,
  id: 1,
  mimeType: 'image/png',
  width: 1456,
  ...overrides,
})

const reqFor = (doc: Record<string, unknown>) => ({
  payload: { findByID: vi.fn(async () => doc) },
})

const resolved = (value: unknown) => Promise.resolve(value)

const validateArgs = (value: Record<string, unknown>, doc: Record<string, unknown>) => ({
  data: value,
  req: reqFor(doc),
  siblingData: value,
})

const can = (access: unknown, role: 'admin' | 'editor' | undefined) =>
  (access as (args: { req: { user?: { roles?: unknown } } }) => boolean)({
    req: { user: role ? { roles: role } : undefined },
  })

describe('Ads collection', () => {
  it('is registered with the expected identity', () => {
    expect(Ads.slug).toBe('ads')
    expect(Ads.labels?.singular).toMatchObject({ en: 'Ad', fr: 'Publicité' })
    expect(config.admin?.useAsTitle).toBe('internalName')
    expect(Ads.admin?.group).toMatchObject({ en: 'Advertising' })
  })

  it('groups fields for editors', () => {
    const names = config.fields
      .filter((candidate) => candidate.type === 'group')
      .map((candidate) => candidate.name)

    expect(names).toEqual(expect.arrayContaining(['identity', 'creatives', 'delivery', 'targeting']))
  })

  it('puts identity fields in the identity group', () => {
    expect(group('identity')?.fields?.map((candidate) => candidate.name)).toEqual(
      expect.arrayContaining(['advertiser', 'status', 'slot']),
    )
  })

  it('keeps internalName top-level because Payload uses it as the title', () => {
    expect(config.fields.some((candidate) => candidate.name === 'internalName')).toBe(true)
    expect(group('identity')?.fields?.map((candidate) => candidate.name)).not.toContain(
      'internalName',
    )
  })

  it('puts both creatives in the creatives group', () => {
    expect(group('creatives')?.fields?.map((candidate) => candidate.name)).toEqual(
      expect.arrayContaining(['desktopCreative', 'mobileCreative']),
    )
  })

  it('puts delivery fields in the delivery group', () => {
    expect(group('delivery')?.fields?.map((candidate) => candidate.name)).toEqual(
      expect.arrayContaining([
        'destinationUrl',
        'labelText',
        'startDate',
        'endDate',
        'weight',
      ]),
    )
  })

  it('keeps targeting fields available for v2', () => {
    expect(group('targeting')?.fields?.map((candidate) => candidate.name)).toEqual(
      expect.arrayContaining(['locale', 'categories', 'regions']),
    )
  })

  it('requires an advertiser relation', () => {
    const advertiser = field('advertiser')

    expect(advertiser?.required).toBe(true)
    expect(advertiser?.relationTo).toBe('advertisers')
  })

  it('defines draft, active and paused statuses', () => {
    const status = field('status')

    expect(status?.type).toBe('select')
    expect(optionValues(status?.options)).toEqual(
      expect.arrayContaining(['draft', 'active', 'paused']),
    )
    expect(optionValues(status?.options)).toHaveLength(3)
  })

  it('feeds slot options from the registry', async () => {
    const slot = field('slot')

    expect(slot?.type).toBe('select')
    expect(await resolveOptions(slot?.options)).toEqual(buildSlotOptions(adSlots))
  })

  it('keeps both creative uploads visible and optional in the schema', () => {
    for (const name of ['desktopCreative', 'mobileCreative']) {
      const creative = field(name)

      expect(creative?.required).toBe(false)
      expect(creative?.relationTo).toBe('media')
      expect(typeof creative?.validate).toBe('function')
    }
  })

  it('shows a creative checklist under the creatives group', () => {
    expect(group('creatives')?.admin?.components?.Description).toBeDefined()
    expect(JSON.stringify(group('creatives')?.admin?.components?.Description)).toMatch(
      /Checklist/i,
    )
  })

  it('validates a creative relation against its slot and Media document', async () => {
    const desktop = field('desktopCreative')
    const valid = validateArgs({ slot: 'top-banner' }, mediaDoc())

    await expect(desktop?.validate?.(1, valid)).resolves.toBe(true)

    const wrongRatio = validateArgs(
      { slot: 'in-article-1' },
      mediaDoc({ height: 600, width: 800 }),
    )
    await expect(desktop?.validate?.(1, wrongRatio)).resolves.toEqual(
      expect.stringContaining('6:5'),
    )

    for (const alt of [{ ar: 'إعلان' }, { fr: 'Publicité' }]) {
      const singleLocaleAlt = validateArgs({ slot: 'top-banner' }, mediaDoc({ alt }))

      await expect(desktop?.validate?.(1, singleLocaleAlt)).resolves.toBe(true)
    }

    const missingAlt = validateArgs(
      { slot: 'top-banner' },
      mediaDoc({ alt: { ar: '', fr: '   ' } }),
    )
    await expect(desktop?.validate?.(1, missingAlt)).resolves.toEqual(
      expect.stringMatching(/alt/i),
    )
  })

  it('validates creative file type and weight', async () => {
    const desktop = field('desktopCreative')

    const oversized = validateArgs(
      { slot: 'top-banner' },
      mediaDoc({ filesize: 501 * 1024 }),
    )
    await expect(desktop?.validate?.(1, oversized)).resolves.toEqual(
      expect.stringContaining('500 KB'),
    )

    const svg = validateArgs(
      { slot: 'top-banner' },
      mediaDoc({ mimeType: 'image/svg+xml' }),
    )
    await expect(desktop?.validate?.(1, svg)).resolves.toEqual(expect.stringMatching(/svg/i))

    const popupGif = validateArgs(
      { slot: 'popup' },
      mediaDoc({ filesize: 1024 * 1024, height: 1000, mimeType: 'image/gif', width: 800 }),
    )
    await expect(desktop?.validate?.(1, popupGif)).resolves.toBe(true)
  })

  it('reads the slot from the identity group when validating creatives', async () => {
    const desktop = field('desktopCreative')
    const wrongRatio = validateArgs(
      { identity: { slot: 'in-article-1' } },
      mediaDoc({ height: 600, width: 800 }),
    )

    await expect(desktop?.validate?.(1, wrongRatio)).resolves.toEqual(
      expect.stringContaining('6:5'),
    )
  })

  it('enforces only the creative breakpoints required by the selected slot', async () => {
    const slot = field('slot')
    const validateSlot = (slotKey: string, creatives: Record<string, unknown>) =>
      resolved(
        slot?.validate?.(slotKey, {
          data: { creatives, identity: { slot: slotKey } },
          siblingData: { slot: slotKey },
        }),
      )

    await expect(validateSlot('in-article-1', { desktopCreative: 1 })).resolves.toBe(true)
    await expect(validateSlot('mobile-bottom-bar', { mobileCreative: 1 })).resolves.toBe(true)
    await expect(
      validateSlot('top-banner', { desktopCreative: 1, mobileCreative: 2 }),
    ).resolves.toBe(true)
    await expect(validateSlot('top-banner', { desktopCreative: 1 })).resolves.toEqual(
      expect.stringMatching(/mobile/i),
    )
    await expect(validateSlot('not-a-real-slot', {})).resolves.toEqual(
      expect.stringMatching(/valid ad slot/i),
    )
  })

  it('wires HTTPS-only validation to destinationUrl', async () => {
    const destinationUrl = field('destinationUrl')

    expect(destinationUrl?.required).toBe(true)
    await expect(resolved(destinationUrl?.validate?.('https://example.com'))).resolves.toBe(true)
    await expect(resolved(destinationUrl?.validate?.('http://example.com'))).resolves.toEqual(
      expect.stringMatching(/https/i),
    )
  })

  it('localizes the label with Arabic and French defaults', () => {
    const labelText = field('labelText')
    const defaultValue = labelText?.defaultValue as
      | ((args: { locale?: string }) => unknown)
      | undefined

    expect(labelText?.localized).toBe(true)
    expect(typeof defaultValue).toBe('function')
    expect(defaultValue?.({ locale: 'ar' })).toBe('إعلان')
    expect(defaultValue?.({ locale: 'fr' })).toBe('Publicité')
  })

  it('wires date order validation to endDate', async () => {
    const endDate = field('endDate')

    await expect(
      resolved(
        endDate?.validate?.('2026-02-01', {
          data: { startDate: '2026-01-01' },
          siblingData: { startDate: '2026-01-01' },
        }),
      ),
    ).resolves.toBe(true)

    await expect(
      resolved(
        endDate?.validate?.('2026-01-01', {
          data: { startDate: '2026-02-01' },
          siblingData: { startDate: '2026-02-01' },
        }),
      ),
    ).resolves.toEqual(expect.stringMatching(/after/i))
  })

  it('requires a positive integer weight', async () => {
    const weight = field('weight')

    await expect(resolved(weight?.validate?.(1))).resolves.toBe(true)
    await expect(resolved(weight?.validate?.(0))).resolves.toEqual(expect.any(String))
    await expect(resolved(weight?.validate?.(1.5))).resolves.toEqual(expect.any(String))
    await expect(resolved(weight?.validate?.(-2))).resolves.toEqual(expect.any(String))
  })

  it('shows slot-specific help under the slot picker', () => {
    const slot = field('slot')

    expect(slot?.admin?.components?.Description).toBeDefined()
    expect(JSON.stringify(slot?.admin?.components?.Description)).toMatch(/SlotHelp|AdSlotHelp/)
  })

  it('exposes advertiser, slot, dates, status and analytics in the list view', () => {
    expect(config.admin?.defaultColumns).toEqual([
      'internalName',
      'advertiser',
      'slot',
      'startDate',
      'endDate',
      'status',
      'analytics',
    ])
  })

  it('allows filtering the list by status and slot', () => {
    expect(field('status')?.admin?.disableListFilter).not.toBe(true)
    expect(field('slot')?.admin?.disableListFilter).not.toBe(true)
  })

  it('registers a duplicate action for renewals', () => {
    const actions = config.admin?.components?.views?.list?.actions

    expect(actions).toBeDefined()
    expect(JSON.stringify(actions)).toMatch(/duplicate/i)
  })

  it('lets admins and editors create and update, but only admins delete', () => {
    expect(can(config.access?.create, 'editor')).toBe(true)
    expect(can(config.access?.create, undefined)).toBe(false)
    expect(can(config.access?.update, 'editor')).toBe(true)
    expect(can(config.access?.delete, 'editor')).toBe(false)
    expect(can(config.access?.delete, 'admin')).toBe(true)
  })

  it('keeps ad records readable only by admins and editors', () => {
    expect(can(config.access?.read, 'admin')).toBe(true)
    expect(can(config.access?.read, 'editor')).toBe(true)
    expect(can(config.access?.read, undefined)).toBe(false)
  })
})
