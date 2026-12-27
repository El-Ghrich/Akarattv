import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const R2_ENV_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_BUCKET',
  'R2_PUBLIC_URL',
  'R2_SECRET_ACCESS_KEY',
] as const

const readProjectFile = async (relativePath: string) =>
  readFile(path.join(process.cwd(), relativePath), 'utf8')

describe('test storage isolation', () => {
  it('clears every R2 credential before tests run', () => {
    for (const key of R2_ENV_KEYS) {
      expect(process.env[key], `${key} must be unset during tests`).toBeFalsy()
    }
  })

  it('clears the R2 variables in the Vitest setup file', async () => {
    const setup = await readProjectFile('vitest.setup.ts')

    for (const key of R2_ENV_KEYS) {
      expect(setup).toContain(`delete process.env.${key}`)
    }
  })

  it('disables the S3 plugin when the R2 variables are absent', async () => {
    const config = await readProjectFile('src/payload.config.ts')

    expect(config).toContain('const r2Enabled = Boolean(')
    expect(config).toContain('enabled: r2Enabled')
  })

  it('does not push the dev schema during tests', async () => {
    const config = await readProjectFile('src/payload.config.ts')

    expect(config).toContain('push: process.env.VITEST ? false : undefined')
  })
})
