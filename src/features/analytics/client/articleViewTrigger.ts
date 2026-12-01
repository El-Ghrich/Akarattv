/** A reader who stays briefly or scrolls has engaged enough to count as a view. */
export const ARTICLE_VIEW_DELAY_MS = 1_000

/**
 * Module scope intentionally matches a page load. Client navigations and
 * component remounts must not produce a second view of the same article.
 */
const viewedArticles = new Set<string>()

export type WatchArticleViewArgs = {
  articleId: string | number
  delayMs?: number
  onView: () => void
}

/** Sends one article view after the delay or on the first scroll. */
export function watchArticleView({
  articleId,
  delayMs = ARTICLE_VIEW_DELAY_MS,
  onView,
}: WatchArticleViewArgs): () => void {
  if (typeof window === 'undefined') return () => {}

  const key = String(articleId)
  if (viewedArticles.has(key)) return () => {}

  let settled = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function cleanup(): void {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }

    window.removeEventListener('scroll', onScroll)
  }

  function finish(): void {
    if (settled) return

    settled = true
    cleanup()
    viewedArticles.add(key)
    onView()
  }

  function onScroll(): void {
    finish()
  }

  window.addEventListener('scroll', onScroll, { passive: true })
  timer = setTimeout(finish, delayMs)

  return cleanup
}

/** Test-only: clears page-load memory between isolated renders. */
export function resetArticleViewTriggerForTests(): void {
  viewedArticles.clear()
}
