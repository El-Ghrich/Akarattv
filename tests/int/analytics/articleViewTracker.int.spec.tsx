import { cleanup, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ArticleViewTracker } from '@/features/analytics/components/ArticleViewTracker'
import {
  ConsentContext,
  type ConsentChoice,
} from '@/features/consent/components/ConsentProvider/context'

const { trackArticleView } = vi.hoisted(() => ({ trackArticleView: vi.fn() }))

vi.mock('@/features/analytics/client/track', () => ({ trackArticleView }))

const withConsent = (consent: ConsentChoice) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ConsentContext.Provider
        value={{
          acceptAnalytics: vi.fn(),
          analyticsEnabled: true,
          closeSettings: vi.fn(),
          consent,
          isReady: true,
          openSettings: vi.fn(),
          rejectAnalytics: vi.fn(),
          settingsOpen: false,
        }}
      >
        {children}
      </ConsentContext.Provider>
    )
  }

const props = {
  articleId: '12',
  locale: 'fr' as const,
  pagePath: '/fr/articles/market',
}

beforeEach(() => {
  trackArticleView.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('ArticleViewTracker', () => {
  it('emits one article view when analytics consent is granted', () => {
    render(<ArticleViewTracker {...props} />, { wrapper: withConsent('granted') })

    expect(trackArticleView).toHaveBeenCalledOnce()
    expect(trackArticleView).toHaveBeenCalledWith(props)
  })

  it('does not emit when consent is denied', () => {
    render(<ArticleViewTracker {...props} />, { wrapper: withConsent('denied') })

    expect(trackArticleView).not.toHaveBeenCalled()
  })
})
