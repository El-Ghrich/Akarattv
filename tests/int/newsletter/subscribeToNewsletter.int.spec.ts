import { beforeEach, describe, expect, it, vi } from 'vitest'

const find = vi.fn()
const create = vi.fn()
const update = vi.fn()
const getPayload = vi.fn()

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))

describe('subscribeToNewsletter', () => {
  beforeEach(() => {
    vi.resetModules()
    find.mockReset()
    create.mockReset()
    update.mockReset()
    getPayload.mockReset()
    getPayload.mockResolvedValue({ create, find, update })
  })

  it('creates a new subscriber', async () => {
    find.mockResolvedValue({ docs: [] })
    create.mockResolvedValue({ id: 1 })

    const { subscribeToNewsletter } = await import('@/features/newsletter/lib/subscribeToNewsletter')
    await expect(
      subscribeToNewsletter({ email: 'user@example.com', locale: 'fr', source: 'home_newsletter' }),
    ).resolves.toEqual({ ok: true })

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'newsletter-subscribers',
        data: expect.objectContaining({
          email: 'user@example.com',
          locale: 'fr',
          source: 'home_newsletter',
          status: 'subscribed',
        }),
        overrideAccess: true,
      }),
    )
    expect(update).not.toHaveBeenCalled()
  })

  it('is idempotent for existing subscribers', async () => {
    find.mockResolvedValue({ docs: [{ id: 9, email: 'user@example.com', status: 'subscribed' }] })

    const { subscribeToNewsletter } = await import('@/features/newsletter/lib/subscribeToNewsletter')
    await expect(
      subscribeToNewsletter({ email: 'user@example.com', locale: 'ar', source: 'article_newsletter' }),
    ).resolves.toEqual({ ok: true })

    expect(create).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'newsletter-subscribers',
        id: 9,
        data: expect.objectContaining({ locale: 'ar', source: 'article_newsletter', status: 'subscribed' }),
        overrideAccess: true,
      }),
    )
  })
})
