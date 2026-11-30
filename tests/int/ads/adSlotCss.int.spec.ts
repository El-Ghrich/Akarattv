import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(
  resolve(process.cwd(), 'src/features/ads/styles/ad-slots.css'),
  'utf8',
)

describe('ad slot render safety net', () => {
  it('contains creatives inside the reserved box', () => {
    expect(css).toMatch(/object-fit:\s*contain/)
    expect(css).toMatch(/block-size:\s*100%/)
  })

  it('paints a neutral background behind creatives', () => {
    expect(css).toMatch(/background:\s*var\(--color-surface\)/)
  })
})
