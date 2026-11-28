import { describe, expect, it, vi } from 'vitest'

const { cacheMocks } = vi.hoisted(() => ({
  cacheMocks: {
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
  },
}))

vi.mock('next/cache', () => cacheMocks)

import { Ads } from '@/collections/Ads'
import { CONTENT_TAGS, revalidationTags } from '@/shared/lib/cacheTags'

type Hook = (args?: { req?: { locale?: string } }) => unknown | Promise<unknown>
const hooks = Ads.hooks as unknown as Record<string, Hook[] | undefined>

describe('ad revalidation', () => {
  it('exports a dedicated ads cache tag', () => {
    expect(CONTENT_TAGS.ads).toBe('ads')
    expect(revalidationTags.ad).toEqual(expect.arrayContaining(['ads']))
  })

  it('does not duplicate tags', () => {
    const tags = revalidationTags.ad

    expect(new Set(tags).size).toBe(tags.length)
  })

  for (const event of ['afterChange', 'afterDelete'] as const) {
    it(`invalidates the ads tag on ${event}`, async () => {
      const registered = hooks[event]
      expect(registered?.length).toBeGreaterThan(0)

      cacheMocks.revalidateTag.mockClear()
      cacheMocks.revalidatePath.mockClear()

      await registered?.[0]?.({ req: { locale: 'ar' } })

      expect(cacheMocks.revalidateTag).toHaveBeenCalledWith('ads', { expire: 0 })
      expect(cacheMocks.revalidatePath).toHaveBeenCalledWith('/', 'layout')
    })
  }

  it('uses the same tags for every site locale', async () => {
    const registered = hooks.afterChange
    expect(registered?.length).toBeGreaterThan(0)

    const tagsFor = async (locale: 'ar' | 'fr') => {
      cacheMocks.revalidateTag.mockClear()
      await registered?.[0]?.({ req: { locale } })
      return cacheMocks.revalidateTag.mock.calls.map(([tag]) => tag)
    }

    expect(await tagsFor('ar')).toEqual(await tagsFor('fr'))
  })
})
