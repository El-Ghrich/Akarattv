import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const initMock = vi.fn()
const captureRouterTransitionStartMock = vi.fn()
const feedbackIntegrationMock = vi.fn(() => ({}))

vi.mock('@sentry/nextjs', () => ({
  init: initMock,
  captureRouterTransitionStart: captureRouterTransitionStartMock,
  feedbackIntegration: feedbackIntegrationMock,
}))

const importClientModule = async (enabled: 'true' | undefined) => {
  vi.resetModules()
  if (enabled === 'true') {
    process.env.NEXT_PUBLIC_SENTRY_ENABLED = 'true'
  } else {
    delete process.env.NEXT_PUBLIC_SENTRY_ENABLED
  }
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return import('@/instrumentation-client')
}

describe('instrumentation-client (dynamic Sentry)', () => {
  beforeEach(() => {
    initMock.mockClear()
    captureRouterTransitionStartMock.mockClear()
    feedbackIntegrationMock.mockClear()
    delete process.env.NEXT_PUBLIC_SENTRY_ENABLED
  })

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SENTRY_ENABLED
    vi.unstubAllEnvs()
  })

  it('calls Sentry.init when NEXT_PUBLIC_SENTRY_ENABLED=true', async () => {
    await importClientModule('true')

    expect(initMock).toHaveBeenCalledTimes(1)
    expect(initMock.mock.calls[0]![0]).toHaveProperty('integrations')
  })

  it('does not call Sentry.init when NEXT_PUBLIC_SENTRY_ENABLED is unset', async () => {
    await importClientModule(undefined)

    expect(initMock).not.toHaveBeenCalled()
  })

  it('isSentryEnabled reflects the env var', async () => {
    const modTrue = (await importClientModule('true')) as { isSentryEnabled: () => boolean }
    expect(modTrue.isSentryEnabled()).toBe(true)

    const modFalse = (await importClientModule(undefined)) as {
      isSentryEnabled: () => boolean
    }
    expect(modFalse.isSentryEnabled()).toBe(false)
  })
})
