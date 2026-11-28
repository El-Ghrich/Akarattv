import type { AdSlotKey } from '@/features/ads/content/adsRegistry'

/**
 * A slot whose desktop and mobile creative requirements are identical, so the
 * database tests only need one media fixture.
 */
export const SLOT: AdSlotKey = 'in-article-1'

export const PUBLIC_AD = {
  id: 42,
  desktopAlt: 'Desktop ad',
  desktopImageUrl: 'https://cdn.example.com/desktop.webp',
  label: 'إعلان',
  link: 'https://example.com/offers',
  mobileAlt: 'Mobile ad',
  mobileImageUrl: 'https://cdn.example.com/mobile.webp',
  weight: 2,
} as const
