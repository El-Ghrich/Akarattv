// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

const projectFile = (relativePath: string) => path.join(process.cwd(), relativePath)
const readProjectFile = (relativePath: string) => readFileSync(projectFile(relativePath), 'utf8')

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const ICO_MAGIC = Buffer.from([0x00, 0x00, 0x01, 0x00])

const PNG_ASSETS = [
  'logo-green.png',
  'logo-white.png',
  'favicon-16x16.png',
  'favicon-32x32.png',
  'apple-touch-icon.png',
  'android-chrome-192x192.png',
  'android-chrome-512x512.png',
]

const pngAlphaAtOrigin = async (png: Buffer): Promise<number> => {
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return data[3] ?? -1
}

describe('brand assets', () => {
  it('ships the renamed SVG logos without scripts', () => {
    for (const name of ['logo-green.svg', 'logo-white.svg']) {
      const svg = readProjectFile(`public/${name}`)

      expect(svg).toContain('<svg')
      expect(svg).not.toContain('<script')
    }
  })

  it('removes the superseded logo files', () => {
    for (const name of [
      'akarattv_logo_green.svg',
      'akarattv_logo_white.svg',
      'akarattv-white.png',
      'akarattv.png',
    ]) {
      expect(existsSync(projectFile(`public/${name}`)), `${name} should be removed`).toBe(false)
    }
  })

  it('generates the PNG and ICO formats from the new logo', () => {
    for (const name of PNG_ASSETS) {
      const bytes = readFileSync(projectFile(`public/${name}`))

      expect(bytes.subarray(0, 8), `${name} must be a PNG`).toEqual(PNG_MAGIC)
    }

    const ico = readFileSync(projectFile('public/favicon.ico'))
    expect(ico.subarray(0, 4)).toEqual(ICO_MAGIC)
  })

  it('uses the new brand assets across the site and config', () => {
    const files = [
      'src/features/navigation/components/SiteHeader/index.tsx',
      'src/features/navigation/components/SiteFooter/index.tsx',
      'src/app/global-not-found.tsx',
      'src/features/seo/lib/seo.ts',
      'next.config.ts',
      'public/manifest.json',
    ]

    for (const file of files) {
      const contents = readProjectFile(file)

      expect(contents, `${file} still references an old logo`).not.toMatch(/akarattv-white\.png|akarattv\.png|akarattv_logo_/)
    }

    expect(readProjectFile('src/features/seo/lib/seo.ts')).toContain("const LOGO_PATH = '/logo-green.png'")
    expect(readProjectFile('src/features/navigation/components/SiteHeader/index.tsx')).toContain("'/logo-white.svg'")
    expect(readProjectFile('src/features/navigation/components/SiteFooter/index.tsx')).toContain('"/logo-white.svg"')
    expect(readProjectFile('src/app/global-not-found.tsx')).toContain('"/logo-white.svg"')
  })

  it('uses the transparent green logo for favicons instead of a solid green square', async () => {
    for (const name of ['favicon-16x16.png', 'favicon-32x32.png']) {
      const bytes = readFileSync(projectFile(`public/${name}`))

      expect(await pngAlphaAtOrigin(bytes), `${name} corner must be transparent`).toBe(0)
    }

    const ico = readFileSync(projectFile('public/favicon.ico'))
    const frameSize = ico.readUInt32LE(6 + 8)
    const frameOffset = ico.readUInt32LE(6 + 12)
    const firstFrame = ico.subarray(frameOffset, frameOffset + frameSize)

    expect(await pngAlphaAtOrigin(firstFrame), 'favicon.ico corner must be transparent').toBe(0)
    expect(readProjectFile('scripts/generate-brand-assets.mjs')).toContain('squareIcon(green')
  })
})
