import { describe, expect, it } from 'vitest'

import { Media } from '@/collections/Media'

type MediaConfigShape = {
  upload?: {
    mimeTypes?: string[]
  }
}

const config = Media as unknown as MediaConfigShape

describe('Media upload formats', () => {
  it('allows animated GIFs alongside the other raster formats', () => {
    expect(config.upload?.mimeTypes).toEqual(
      expect.arrayContaining([
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/avif',
        'image/gif',
      ]),
    )
  })

  it('still blocks SVG', () => {
    expect(config.upload?.mimeTypes).not.toContain('image/svg+xml')
  })
})
