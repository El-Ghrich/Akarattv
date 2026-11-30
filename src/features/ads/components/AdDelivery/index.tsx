'use client'

import { useEffect, useRef, useState } from 'react'

import type { AdSlotKey } from '@/features/ads/content/adsRegistry'
import { trackAdClick, trackAdView } from '@/features/analytics/client/track'
import { useAnalyticsConsent } from '@/features/analytics/client/useAnalyticsConsent'
import type { Locale } from '@/i18n/routing'
import { buildAdRequestUrl } from '@/features/ads/lib/adRequest'
import type { PublicAd } from '@/features/ads/lib/adPayloadMapper'
import { pickAdByWeight } from '@/features/ads/lib/adWeightedPick'

export type AdHouseAd = {
  href: string
  label: string
}

export type AdDeliveryClientProps = {
  category?: string
  houseAd?: AdHouseAd
  locale: Locale
  slot: AdSlotKey
}

type AdState = 'empty' | 'house' | 'loaded' | 'loading'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const nonEmptyString = (value: unknown): boolean =>
  typeof value === 'string' && Boolean(value.trim())

const optionalString = (value: unknown): boolean =>
  value === undefined || nonEmptyString(value)

const isPublicAd = (value: unknown): value is PublicAd => {
  if (!isRecord(value)) return false

  const desktop = nonEmptyString(value.desktopAlt) && nonEmptyString(value.desktopImageUrl)
  const mobile = nonEmptyString(value.mobileAlt) && nonEmptyString(value.mobileImageUrl)

  return (
    typeof value.id === 'number' &&
    (desktop || mobile) &&
    optionalString(value.desktopAlt) &&
    optionalString(value.desktopImageUrl) &&
    nonEmptyString(value.label) &&
    nonEmptyString(value.link) &&
    optionalString(value.mobileAlt) &&
    optionalString(value.mobileImageUrl) &&
    typeof value.weight === 'number' &&
    Number.isFinite(value.weight) &&
    value.weight > 0
  )
}

/**
 * Server components render an empty shell only. Ad selection starts in this
 * effect, after hydration, so containing pages remain statically cacheable.
 */
export function AdDeliveryClient({
  category,
  houseAd,
  locale,
  slot,
}: AdDeliveryClientProps) {
  const [ad, setAd] = useState<PublicAd | null>(null)
  const [state, setState] = useState<AdState>('loading')
  const creativeRef = useRef<HTMLDivElement | null>(null)
  const analyticsEnabled = useAnalyticsConsent()
  const emptyState: AdState = houseAd ? 'house' : 'empty'
  const dir = locale === 'ar' ? 'rtl' : 'ltr'
  const adId = ad?.id

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false

    setAd(null)
    setState('loading')

    const load = async () => {
      try {
        const response = await fetch(buildAdRequestUrl({ category, locale, slot }), {
          signal: controller.signal,
        })

        if (!response.ok) throw new Error(`Ad request failed: ${response.status}`)

        const body: unknown = await response.json()
        const ads = isRecord(body) && Array.isArray(body.ads) ? body.ads.filter(isPublicAd) : []
        const picked = pickAdByWeight(ads, Math.random())

        if (cancelled) return

        setAd(picked)
        setState(picked ? 'loaded' : emptyState)
      } catch {
        if (cancelled) return

        setAd(null)
        setState(emptyState)
      }
    }

    void load()

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [category, emptyState, locale, slot])

  useEffect(() => {
    if (!analyticsEnabled || adId === undefined || state !== 'loaded') return

    const node = creativeRef.current
    if (!node) return

    const view = () => trackAdView({ adId, locale, slot })

    if (typeof IntersectionObserver === 'undefined') {
      view()
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return

        observer.disconnect()
        view()
      },
      { threshold: 0.25 },
    )
    observer.observe(node)

    return () => observer.disconnect()
  }, [adId, analyticsEnabled, locale, slot, state])

  if (state === 'loaded' && ad) {
    const desktop =
      ad.desktopImageUrl && ad.desktopAlt
        ? { alt: ad.desktopAlt, url: ad.desktopImageUrl }
        : null
    const mobile =
      ad.mobileImageUrl && ad.mobileAlt ? { alt: ad.mobileAlt, url: ad.mobileImageUrl } : null
    const image = desktop ?? mobile

    if (image) {
      return (
        <div className="ad-delivery" data-ad-state="loaded" dir={dir} lang={locale} ref={creativeRef}>
          <a
            className="ad-delivery__link"
            href={ad.link}
            onClick={() => {
              if (analyticsEnabled) trackAdClick({ adId: ad.id, locale, slot })
            }}
            rel="sponsored noopener"
            target="_blank"
          >
            <span className="ad-slot__label">{ad.label}</span>
            <picture>
              {desktop && mobile ? (
                <source media="(max-width: 639px)" srcSet={mobile.url} />
              ) : null}
              <img alt={image.alt || ad.label} src={image.url} />
            </picture>
          </a>
        </div>
      )
    }
  }

  if (state === 'house' && houseAd) {
    return (
      <div className="ad-delivery" data-ad-state="house" dir={dir} lang={locale}>
        <a
          className="ad-delivery__link"
          href={houseAd.href}
          rel="sponsored noopener"
          target="_blank"
        >
          <span className="ad-slot__label">{houseAd.label}</span>
        </a>
      </div>
    )
  }

  return (
    <div
      aria-hidden={state === 'empty'}
      className="ad-delivery"
      data-ad-state={state}
      dir={dir}
      lang={locale}
    />
  )
}

export default AdDeliveryClient
