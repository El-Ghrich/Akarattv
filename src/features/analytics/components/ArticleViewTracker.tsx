'use client'

import { useEffect } from 'react'

import type { Locale } from '@/i18n/routing'

import { trackArticleView } from '../client/track'
import { useAnalyticsConsent } from '../client/useAnalyticsConsent'

export type ArticleViewTrackerProps = {
  articleId: string | number
  locale: Locale
  pagePath: string
}

export function ArticleViewTracker({ articleId, locale, pagePath }: ArticleViewTrackerProps) {
  const enabled = useAnalyticsConsent()

  useEffect(() => {
    if (!enabled) return

    trackArticleView({ articleId, locale, pagePath })
  }, [articleId, enabled, locale, pagePath])

  return null
}

export default ArticleViewTracker
