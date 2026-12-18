import { beforeEach, describe, expect, it, vi } from 'vitest'

const searchArticles = vi.fn()

vi.mock('@/features/search/lib/searchArticles', () => ({ searchArticles }))

describe('GET /api/search', () => {
  beforeEach(() => {
    vi.resetModules()
    searchArticles.mockReset()
  })

  it('returns matching articles for a valid query', async () => {
    searchArticles.mockResolvedValue([
      { id: 1, slug: 'a', title: 'A', excerpt: 'E', publishedAt: null, category: 'Cat', imageUrl: null },
    ])

    const { GET } = await import('@/app/api/search/route')
    const response = await GET(new Request('http://localhost/api/search?locale=fr&q=logement'))

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    await expect(response.json()).resolves.toEqual({
      results: [
        { id: 1, slug: 'a', title: 'A', excerpt: 'E', publishedAt: null, category: 'Cat', imageUrl: null },
      ],
    })
    expect(searchArticles).toHaveBeenCalledWith({ locale: 'fr', q: 'logement', limit: 8 })
  })

  it('rejects invalid requests', async () => {
    const { GET } = await import('@/app/api/search/route')
    const response = await GET(new Request('http://localhost/api/search?locale=fr&q=a'))

    expect(response.status).toBe(400)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(searchArticles).not.toHaveBeenCalled()
  })

  it('returns 503 when search fails', async () => {
    searchArticles.mockRejectedValue(new Error('db down'))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { GET } = await import('@/app/api/search/route')
    const response = await GET(new Request('http://localhost/api/search?locale=ar&q=سكن'))

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(consoleError).toHaveBeenCalled()
  })
})
