import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const readProjectFile = async (relativePath: string) =>
  readFile(path.join(process.cwd(), relativePath), 'utf8')

describe('SEO documentation', () => {
  it('documents canonical URLs, sitemaps, alternates and the domain checklist', async () => {
    const doc = await readProjectFile('docs/seo.md')

    for (const expected of [
      'NEXT_PUBLIC_SERVER_URL',
      '/sitemap.xml',
      '/news-sitemap.xml',
      'hreflang',
      'canonical',
      'Copy to locale',
      'Google Search Console',
      'twitter-image',
    ]) {
      expect(doc, `docs/seo.md should mention ${expected}`).toContain(expected)
    }
  })

  it('documents the canonical URL env var without shipping a real domain', async () => {
    const example = await readProjectFile('.env.example')
    const lines = example.split(/\r?\n/)

    expect(lines).toContain('NEXT_PUBLIC_SERVER_URL=')
  })

  it('links the SEO doc from the project brief', async () => {
    const readme = await readProjectFile('docs/README.md')

    expect(readme).toContain('./seo.md')
  })
})
