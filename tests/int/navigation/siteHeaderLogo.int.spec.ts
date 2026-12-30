// @vitest-environment node

import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const header = readFileSync(
  path.join(process.cwd(), 'src/features/navigation/components/SiteHeader/index.tsx'),
  'utf8',
)

describe('navbar logo', () => {
  it('renders the white logo larger than the previous h-9 / sm:h-11 size', () => {
    const match = /<Image[\s\S]*?className="([^"]+)"/.exec(header)

    expect(match).not.toBeNull()
    expect(match?.[1]).toContain('h-12')
    expect(match?.[1]).toContain('sm:h-16')
  })
})
