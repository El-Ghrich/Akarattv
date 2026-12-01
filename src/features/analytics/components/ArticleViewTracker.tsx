'use client'

import { useEffect } from 'react'

import type { Locale } from '@/i18n/routing'

import { trackAnonymousArticleView } from '../client/anonymousTrack'
import { watchArticleView } from '../client/articleViewTrigger'
import { trackArticleView } from '../client/track'
import { useAnalyticsStream } from '../client/useAnalyticsConsent'

export type ArticleViewTrackerProps = {
  articleId: string | number
  locale: Locale
  pagePath: string
}

export function ArticleViewTracker({ articleId, locale, pagePath }: ArticleViewTrackerProps) {
  const stream = useAnalyticsStream()

  useEffect(() => {
    if (stream === 'off') return

    return watchArticleView({
      articleId,
      onView: () => {
        if (stream === 'consent') {
          trackArticleView({ articleId, locale, pagePath })
        } else {
          trackAnonymousArticleView({ articleId, locale })
        }
      },
    })
  }, [articleId, locale, pagePath, stream])

  return null
}

export default ArticleViewTracker
