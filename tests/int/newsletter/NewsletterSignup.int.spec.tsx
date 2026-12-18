import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NewsletterSignup } from '@/features/newsletter/components/NewsletterSignup'

describe('NewsletterSignup', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('submits email and shows success state', async () => {
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) } as Response)

    render(
      <NewsletterSignup
        button="Subscribe"
        description="Desc"
        emailLabel="Email"
        errorMessage="Error"
        id="newsletter-section"
        locale="fr"
        placeholder="you@example.com"
        privacy="Privacy"
        source="home_newsletter"
        successDescription="Thanks for subscribing."
        successTitle="Subscribed"
        title="Newsletter"
        titleId="newsletter-title"
      />,
    )

    fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), {
      target: { value: 'user@example.com' },
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }))
    })

    expect(fetchMock).toHaveBeenCalledWith('/api/newsletter/subscribe', expect.objectContaining({ method: 'POST' }))
    expect(screen.getByRole('status').textContent).toContain('Subscribed')
    expect(screen.getByText('Thanks for subscribing.')).toBeTruthy()
  })
})
