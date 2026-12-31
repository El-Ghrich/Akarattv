import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const initMock = vi.fn()

vi.mock('@sentry/nextjs', () => ({
  init: initMock,
}))

const importServerModule = async (enabled: 'true' | undefined) => {
  vi.resetModules()
  if (enabled === 'true') {
    process.env.SENTRY_ENABLED = 'true'
  } else {
    delete process.env.SENTRY_ENABLED
  }
  return import('@/sentry.server.config')
}

describe('sentry.server.config (dynamic Sentry)', () => {
  beforeEach(() => {
    initMock.mockClear()
    delete process.env.SENTRY_ENABLED
  })

  afterEach(() => {
    delete process.env.SENTRY_ENABLED
    vi.unstubAllEnvs()
  })

  it('calls Sentry.init when SENTRY_ENABLED=true', async () => {
    await importServerModule('true')

    expect(initMock).toHaveBeenCalledTimes(1)
  })

  it('does not call Sentry.init when SENTRY_ENABLED is unset', async () => {
    await importServerModule(undefined)

    expect(initMock).not.toHaveBeenCalled()
  })

  it('isSentryEnabled reflects the env var', async () => {
    const modTrue = (await importServerModule('true')) as { isSentryEnabled: () => boolean }
    expect(modTrue.isSentryEnabled()).toBe(true)

    const modFalse = (await importServerModule(undefined)) as {
      isSentryEnabled: () => boolean
    }
    expect(modFalse.isSentryEnabled()).toBe(false)
  })
})
