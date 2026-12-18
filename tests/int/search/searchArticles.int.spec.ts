import { beforeEach, describe, expect, it, vi } from 'vitest'

const find = vi.fn()
const getPayload = vi.fn()

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))

describe('searchArticles', () => {
  beforeEach(() => {
    vi.resetModules()
    find.mockReset()
    getPayload.mockReset()
    getPayload.mockResolvedValue({ find })
  })

  it('queries published articles by title/excerpt for the locale', async () => {
    find.mockResolvedValue({
      docs: [
        {
          id: 7,
          slug: 'logement-2026',
          title: 'Logement 2026',
          excerpt: 'Résumé',
          publishedAt: '2026-12-01T10:00:00.000Z',
          category: { name: 'Economie' },
          heroImage: { url: 'https://cdn.example.com/img.webp' },
        },
      ],
    })

    const { searchArticles } = await import('@/features/search/lib/searchArticles')
    const results = await searchArticles({ locale: 'fr', q: 'logement', limit: 8 })

    expect(getPayload).toHaveBeenCalled()
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'articles',
        depth: 1,
        fallbackLocale: false,
        limit: 8,
        locale: 'fr',
        overrideAccess: false,
        sort: '-publishedAt',
        where: {
          and: [
            { _status: { equals: 'published' } },
            {
              or: [{ title: { contains: 'logement' } }, { excerpt: { contains: 'logement' } }],
            },
          ],
        },
      }),
    )

    expect(results).toEqual([
      {
        id: 7,
        slug: 'logement-2026',
        title: 'Logement 2026',
        excerpt: 'Résumé',
        publishedAt: '2026-12-01T10:00:00.000Z',
        category: 'Economie',
        imageUrl: 'https://cdn.example.com/img.webp',
      },
    ])
  })

  it('returns empty array when nothing matches', async () => {
    find.mockResolvedValue({ docs: [] })
    const { searchArticles } = await import('@/features/search/lib/searchArticles')

    await expect(searchArticles({ locale: 'ar', q: 'سكن', limit: 5 })).resolves.toEqual([])
  })
})
