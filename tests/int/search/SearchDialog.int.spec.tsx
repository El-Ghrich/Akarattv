import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SearchDialog } from '@/features/search/components/SearchDialog'

describe('SearchDialog', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('debounces search requests and renders results', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        results: [
          {
            id: 1,
            slug: 'logement-2026',
            title: 'Logement 2026',
            excerpt: 'Resume',
            publishedAt: null,
            category: 'Economie',
            imageUrl: null,
          },
        ],
      }),
    } as Response)

    render(<SearchDialog locale="fr" labels={{ placeholder: 'Recherche', title: 'Recherche', noResults: 'Aucun resultat', close: 'Fermer' }} />)

    fireEvent.click(screen.getByRole('button', { name: 'Recherche' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Recherche' }), {
      target: { value: 'logement' },
    })

    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(300)
    })
    await act(async () => {
      await Promise.resolve()
    })

    expect(fetchMock).toHaveBeenCalledWith('/api/search?locale=fr&q=logement', expect.any(Object))
    expect(screen.getByRole('link', { name: /Logement 2026/i })).toBeTruthy()
  })
})
