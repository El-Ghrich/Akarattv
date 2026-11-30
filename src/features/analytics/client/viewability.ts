/** A view is only credible when half the creative stays visible for a second. */
export const AD_VIEW_MIN_RATIO = 0.5
export const AD_VIEW_MIN_VISIBLE_MS = 1_000

/**
 * Module scope intentionally matches a page load. Unmounting a slot or loading
 * a new ad in it must not produce a second view of the same ad.
 */
const viewedAdIds = new Set<string>()

export type ObserveAdViewArgs = {
  adId: string | number
  onView: () => void
  target: Element
}

/** Observes one ad creative until it qualifies for a view or is unmounted. */
export function observeAdView({
  adId,
  onView,
  target,
}: ObserveAdViewArgs): () => void {
  const key = String(adId)
  if (viewedAdIds.has(key)) return () => {}

  const recordView = () => {
    if (viewedAdIds.has(key)) return

    viewedAdIds.add(key)
    onView()
  }

  if (typeof IntersectionObserver === 'undefined') {
    recordView()

    return () => {}
  }

  let visibleTimer: ReturnType<typeof setTimeout> | undefined

  const clearVisibleTimer = () => {
    if (visibleTimer === undefined) return

    clearTimeout(visibleTimer)
    visibleTimer = undefined
  }

  const startVisibleTimer = () => {
    if (visibleTimer !== undefined || viewedAdIds.has(key)) return

    visibleTimer = setTimeout(() => {
      visibleTimer = undefined
      recordView()
      observer.disconnect()
    }, AD_VIEW_MIN_VISIBLE_MS)
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.find((item) => item.target === target) ?? entries.at(-1)
      const visible =
        Boolean(entry?.isIntersecting) &&
        typeof entry?.intersectionRatio === 'number' &&
        entry.intersectionRatio >= AD_VIEW_MIN_RATIO

      if (visible) {
        startVisibleTimer()
        return
      }

      clearVisibleTimer()
    },
    { threshold: AD_VIEW_MIN_RATIO },
  )

  observer.observe(target)

  return () => {
    clearVisibleTimer()
    observer.disconnect()
  }
}

/** Test-only: clears the page-load view memory between isolated renders. */
export function resetAdViewabilityForTests(): void {
  viewedAdIds.clear()
}
