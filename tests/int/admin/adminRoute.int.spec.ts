import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

type PayloadConfigShape = {
  admin?: {
    components?: {
      views?: Record<string, { path?: string }>
    }
    meta?: {
      robots?: string | { index?: boolean; follow?: boolean }
    }
  }
  routes?: { admin?: string }
  serverURL?: string
}

const root = process.cwd()
const source = (relativePath: string) => path.join(root, relativePath)
/** First import of the full Payload config is slow on a cold Vitest cache. */
const CONFIG_TIMEOUT = 120_000

const loadConfig = async (): Promise<PayloadConfigShape> => {
  vi.resetModules()
  const { default: config } = await import('@/payload.config')
  return config as unknown as PayloadConfigShape
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Payload admin route', () => {
  it('uses /idara and keeps the ads report as a nested custom view', async () => {
    const config = await loadConfig()

    expect(config.routes?.admin).toBe('/idara')
    expect(config.admin?.components?.views?.adsReport?.path).toBe('/ads-report')
  }, CONFIG_TIMEOUT)

  it('marks admin pages as noindex', async () => {
    const config = await loadConfig()

    expect(config.admin?.meta?.robots).toEqual({ index: false, follow: false })
  }, CONFIG_TIMEOUT)

  it('uses NEXT_PUBLIC_SERVER_URL for Payload links when configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://example.test')
    const config = await loadConfig()

    expect(config.serverURL).toBe('https://example.test')
  }, CONFIG_TIMEOUT)

  it('moves the generated Payload route folder to idara', async () => {
    await expect(
      stat(source('src/app/(payload)/idara/[[...segments]]/page.tsx')),
    ).resolves.toBeDefined()
    await expect(stat(source('src/app/(payload)/admin'))).rejects.toThrow()

    const layout = await readFile(source('src/app/(payload)/layout.tsx'), 'utf8')
    expect(layout).toContain("from './idara/importMap.js'")
  })

  it('keeps robots away from both admin paths and advertises both sitemaps', async () => {
    const robots = await readFile(source('src/app/robots.ts'), 'utf8')

    expect(robots).toContain("disallow: ['/idara', '/admin', '/api', '/payload-jobs']")
    expect(robots).toContain("absoluteURL('/sitemap.xml')")
    expect(robots).toContain("absoluteURL('/news-sitemap.xml')")
  })

  it('leaves /admin unmatched by next-intl so it returns 404', async () => {
    const proxy = await readFile(source('src/proxy.ts'), 'utf8')

    expect(proxy).toContain('api|idara|admin|my-route')
  })

  it('removes hardcoded /admin paths from runtime and test files', async () => {
    const files = [
      'src/features/ads/content/slots.ts',
      'src/features/analytics/components/AdsReport/ReportControls.tsx',
      'src/features/analytics/server/validate.ts',
      'src/features/consent/components/GoogleAnalytics/index.tsx',
      'tests/e2e/admin.e2e.spec.ts',
      'tests/helpers/login.ts',
      'tests/int/auth/loginSecurity.int.spec.ts',
    ]

    for (const file of files) {
      const content = await readFile(source(file), 'utf8')
      expect(content, `${file} still references /admin`).not.toMatch(/\/admin\b/)
    }
  })
})
