import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/i18n/navigation', () => ({
  getPathname: vi.fn(({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`),
}))

import { shouldNoindex } from '@/features/seo/lib/noindex'
import { siteRobots } from '@/features/seo/lib/seo'

const readProjectFile = async (relativePath: string) =>
  readFile(path.join(process.cwd(), relativePath), 'utf8')

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('temporary global noindex', () => {
  it('noindexes explicitly even when a canonical domain is configured', () => {
    vi.stubEnv('SEO_NOINDEX', 'true')
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://akarattv.example')

    expect(shouldNoindex()).toBe(true)
  })

  it('noindexes by default while the canonical domain is missing', () => {
    vi.stubEnv('SEO_NOINDEX', '')
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', '')

    expect(shouldNoindex()).toBe(true)
  })

  it('allows indexing only when explicitly enabled and a domain is configured', () => {
    vi.stubEnv('SEO_NOINDEX', 'false')
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://akarattv.example')

    expect(shouldNoindex()).toBe(false)
  })

  it('exposes the same decision as Next metadata robots', () => {
    vi.stubEnv('SEO_NOINDEX', 'true')
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://akarattv.example')

    expect(siteRobots()).toEqual({ index: false, follow: false })

    vi.stubEnv('SEO_NOINDEX', 'false')
    expect(siteRobots()).toBeUndefined()
  })

  it('adds an X-Robots-Tag to every response while noindex is on', async () => {
    const config = await readProjectFile('next.config.ts')

    expect(config).toContain("source: '/:path*'")
    expect(config).toContain("key: 'X-Robots-Tag'")
    expect(config).toContain("value: 'noindex, nofollow'")
    expect(config).toContain('shouldNoindex()')
  })

  it('applies the metadata gate to the public layout and article pages', async () => {
    const layout = await readProjectFile('src/app/(frontend)/[locale]/layout.tsx')
    const article = await readProjectFile(
      'src/app/(frontend)/[locale]/articles/[slug]/page.tsx',
    )

    expect(layout).toContain('robots: siteRobots()')
    expect(article).toContain('siteRobots()')
    expect(article).not.toContain('robots: preview ? { follow: false, index: false } : undefined')
  })

  it('documents the temporary switch and the Search Console handover', async () => {
    const doc = await readProjectFile('docs/seo.md')
    const example = await readProjectFile('.env.example')

    expect(doc).toContain('SEO_NOINDEX')
    expect(doc).toContain('noindex, nofollow')
    expect(doc).toContain('Search Console')
    expect(example).toContain('SEO_NOINDEX=')
  })
})
