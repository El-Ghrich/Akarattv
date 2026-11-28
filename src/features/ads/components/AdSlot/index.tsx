import type { CSSProperties, ReactNode } from 'react'

import { AdDeliveryClient } from '@/features/ads/components/AdDelivery'
import { adsCopy } from '@/features/ads/content/adsCopy'
import { getAdSlot, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import type { Locale } from '@/i18n/routing'
import { describeDisplay, displayValues } from '@/features/ads/lib/adDisplay'
import { adsDebugEnabled } from '@/features/ads/lib/adsDebug'

export type AdSlotProps = {
  /** Category slug used for targeted ads; omitted on site-wide slots. */
  category?: string
  children?: ReactNode
  /**
   * Kept for callers that already know an ad is available. Delivery itself is
   * client-side, so the server never chooses a creative.
   */
  hasActiveAd?: boolean
  locale: Locale
  slot: AdSlotKey
}

/**
 * Server shell only. It reserves the correct aspect-ratio space while the
 * client child fetches an ad, and exposes the collapse strategy through data
 * attributes. No ad is selected here: the page stays cacheable.
 */
export function AdSlot({
  category,
  children,
  hasActiveAd = false,
  locale,
  slot,
}: AdSlotProps) {
  const definition = getAdSlot(slot)
  const delivery = children ?? (
    <AdDeliveryClient category={category} locale={locale} slot={slot} />
  )
  const hasContent = Boolean(delivery) || hasActiveAd

  if (!adsDebugEnabled && !hasContent) return null

  const hiddenClasses = [
    definition.display.mobile === 'hidden' ? 'ad-slot--mobile-hidden' : '',
    definition.display.desktop === 'hidden' ? 'ad-slot--desktop-hidden' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const mobile = displayValues(definition.display.mobile)
  const desktop = displayValues(definition.display.desktop)
  const style = {
    '--ad-mobile-max': mobile.max,
    '--ad-mobile-ratio': mobile.ratio,
    '--ad-desktop-max': desktop.max,
    '--ad-desktop-ratio': desktop.ratio,
  } as CSSProperties

  const isDebugPlaceholder = adsDebugEnabled && !hasContent
  const debugText = isDebugPlaceholder
    ? `${slot} · mobile ${describeDisplay(definition.display.mobile)} · desktop ${describeDisplay(
        definition.display.desktop,
      )} · ${definition.collapseStrategy}`
    : null

  return (
    <aside
      aria-hidden={!hasContent}
      aria-label={"`${definition.label[locale]} — ${adsCopy[locale].marker}`"}
      className={[
        'ad-slot',
        definition.kind === 'overlay-bar' ? 'ad-slot--overlay-bar' : '',
        isDebugPlaceholder ? 'ad-slot--debug' : '',
        hiddenClasses,
      ]
        .filter(Boolean)
        .join(' ')}
      data-collapse-strategy={definition.collapseStrategy}
      data-slot={slot}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      lang={locale}
      style={style}
    >
      <div className="ad-slot__frame">
        {isDebugPlaceholder ? (
          <span className="ad-slot__label">{adsCopy[locale].marker}</span>
        ) : null}
        <div className="ad-slot__creative">{delivery}</div>
      </div>
    </aside>
  )
}

export default AdSlot
