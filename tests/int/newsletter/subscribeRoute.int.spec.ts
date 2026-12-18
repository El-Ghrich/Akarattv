import { beforeEach, describe, expect, it, vi } from 'vitest'

const subscribeToNewsletter = vi.fn()

vi.mock('@/features/newsletter/lib/subscribeToNewsletter', () => ({ subscribeToNewsletter }))

describe('POST /api/newsletter/subscribe', () => {
  beforeEach(() => {
    vi.resetModules()
    subscribeToNewsletter.mockReset()
  })

  it('subscribes a valid email', async () => {
    subscribeToNewsletter.mockResolvedValue({ ok: true })
    const { POST } = await import('@/app/api/newsletter/subscribe/route')

    const response = await POST(
      new Request('http://localhost/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'user@example.com', locale: 'fr', source: 'home_newsletter' }),
      }),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(subscribeToNewsletter).toHaveBeenCalledWith({
      email: 'user@example.com',
      locale: 'fr',
      source: 'home_newsletter',
    })
  })

  it('rejects invalid payloads', async () => {
    const { POST } = await import('@/app/api/newsletter/subscribe/route')
    const response = await POST(
      new Request('http://localhost/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'bad', locale: 'fr' }),
      }),
    )

    expect(response.status).toBe(400)
    expect(subscribeToNewsletter).not.toHaveBeenCalled()
  })
})
