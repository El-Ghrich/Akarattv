import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { useEntityMetrics, useTranslation } = vi.hoisted(() => ({
  useEntityMetrics: vi.fn(),
  useTranslation: vi.fn(() => ({ i18n: { language: 'en' } })),
}))

vi.mock('@payloadcms/ui', () => ({ useTranslation }))
vi.mock('@/features/analytics/client/useEntityMetrics', () => ({ useEntityMetrics }))

import { AdMetricsCell } from '@/features/analytics/components/AdMetricsCell'
import { ArticleViewsCell } from '@/features/analytics/components/ArticleViewsCell'

const totals = {
  views: 12,
  clicks: 3,
  consentedViews: 10,
  anonymousViews: 2,
  consentedClicks: 2,
  anonymousClicks: 1,
}

const rowData = {
  id: 1,
  identity: { status: 'paused' },
  delivery: {},
}

beforeEach(() => {
  vi.clearAllMocks()
  useTranslation.mockReturnValue({ i18n: { language: 'en' } })
  useEntityMetrics.mockReturnValue({ loading: false, totals })
})

afterEach(cleanup)

describe('admin metric cells stream split', () => {
  it('keeps combined ad numbers visible and explains the split in the tooltip', () => {
    render(<AdMetricsCell {...({ rowData } as unknown as Parameters<typeof AdMetricsCell>[0])} />)

    const value = screen.getByTitle(
      '12 Views (10 consented · 2 anonymous) · 3 Clicks (2 consented · 1 anonymous)',
    )

    expect(value.textContent).toContain('12 Views')
    expect(value.textContent).toContain('3 Clicks')
  })

  it('keeps combined article views visible and explains the split in the tooltip', () => {
    render(
      <ArticleViewsCell
        {...({ rowData } as unknown as Parameters<typeof ArticleViewsCell>[0])}
      />,
    )

    expect(screen.getByText('12')).toBeTruthy()
    expect(screen.getByTitle('12 Views (10 consented · 2 anonymous)')).toBeTruthy()
  })
})
