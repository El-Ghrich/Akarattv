import { act, cleanup, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ArticleViewTracker } from '@/features/analytics/components/ArticleViewTracker'
import { resetArticleViewTriggerForTests } from '@/features/analytics/client/articleViewTrigger'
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

const renderTracker = (consent: ConsentChoice = 'granted') =>
  render(<ArticleViewTracker {...props} />, { wrapper: withConsent(consent) })

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const scroll = () => {
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

beforeEach(() => {
  resetArticleViewTriggerForTests()
  trackArticleView.mockReset()
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  resetArticleViewTriggerForTests()
  vi.useRealTimers()
})

describe('ArticleViewTracker', () => {
  it('waits for the short delay before sending one article view', async () => {
    const { unmount } = renderTracker()

    expect(trackArticleView).not.toHaveBeenCalled()

    await advance(999)
    expect(trackArticleView).not.toHaveBeenCalled()

    await advance(1)
    expect(trackArticleView).toHaveBeenCalledOnce()
    expect(trackArticleView).toHaveBeenCalledWith(props)

    await advance(5_000)
    expect(trackArticleView).toHaveBeenCalledOnce()
    unmount()
  })

  it('sends the view on the first scroll and cancels the delay', async () => {
    const { unmount } = renderTracker()

    scroll()

    expect(trackArticleView).toHaveBeenCalledOnce()
    expect(trackArticleView).toHaveBeenCalledWith(props)

    scroll()
    await advance(5_000)

    expect(trackArticleView).toHaveBeenCalledOnce()
    unmount()
  })

  it('does not send a second view after a rerender or remount in the same page load', async () => {
    const view = renderTracker()
    view.rerender(<ArticleViewTracker {...props} />)
    view.unmount()

    renderTracker()

    await advance(2_000)

    expect(trackArticleView).toHaveBeenCalledOnce()
  })

  it('records a new view after a page reload', async () => {
    const first = renderTracker()
    await advance(1_000)
    first.unmount()

    resetArticleViewTriggerForTests()
    renderTracker()

    await advance(1_000)

    expect(trackArticleView).toHaveBeenCalledTimes(2)
  })

  it('does not send when analytics consent is denied', async () => {
    const { unmount } = renderTracker('denied')

    scroll()
    await advance(2_000)

    expect(trackArticleView).not.toHaveBeenCalled()
    unmount()
  })
})
