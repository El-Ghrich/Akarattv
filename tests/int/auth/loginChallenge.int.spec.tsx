// @vitest-environment jsdom

import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const { useTranslation } = vi.hoisted(() => ({
  useTranslation: vi.fn(() => ({ i18n: { language: 'en' } })),
}))

vi.mock('@payloadcms/ui', () => ({ useTranslation }))

import { LoginChallenge } from '@/features/auth/components/LoginChallenge'

describe('LoginChallenge error reporting', () => {
  it('shows the server message instead of a generic failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ errors: [{ message: 'Too many login attempts.' }] }), {
          status: 429,
          statusText: 'Too Many Requests',
        }),
      ),
    )

    render(<LoginChallenge />)

    await waitFor(() => {
      expect(screen.getByText('Too many login attempts.')).toBeTruthy()
    })
    expect(screen.queryByText('Impossible de charger la vérification. Rechargez la page.')).toBe(
      null,
    )
  })
})
