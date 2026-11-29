// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { useSelection, toast, reload } = vi.hoisted(() => ({
  useSelection: vi.fn(),
  toast: { error: vi.fn() },
  reload: vi.fn(),
}))

vi.mock('@payloadcms/ui', () => ({ toast, useSelection }))

import { DuplicateAdAction } from '@/features/ads/components/DuplicateAdAction'

const jsonResponse = (body: unknown, status = 200, statusText = 'OK') =>
  new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json' },
    status,
    statusText,
  })

describe('DuplicateAdAction error reporting', () => {
  beforeEach(() => {
    cleanup()
    vi.clearAllMocks()
    useSelection.mockReturnValue({ selectedIDs: [7] })
    vi.stubGlobal('location', { reload })
  })

  it('shows the exact validation error and does not reload', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ doc: { id: 7, internalName: 'Ad' } }))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            details: [
              { field: 'delivery.endDate', message: 'End date must be after start date.' },
            ],
            error: 'Invalid ad data: delivery.endDate: End date must be after start date.',
            errors: [],
          },
          400,
          'Bad Request',
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    render(<DuplicateAdAction />)
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Ad 7: delivery.endDate: End date must be after start date.',
      )
    })
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not report an error when every duplication succeeded', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ doc: { id: 7, internalName: 'Ad' } }))
      .mockResolvedValueOnce(jsonResponse({ doc: { id: 8 } }, 201, 'Created'))
    vi.stubGlobal('fetch', fetchMock)

    render(<DuplicateAdAction />)
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }))

    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(toast.error).not.toHaveBeenCalled()
  })
})
