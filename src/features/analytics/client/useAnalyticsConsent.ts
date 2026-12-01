'use client'

import { useContext } from 'react'

import { ConsentContext } from '@/features/consent/components/ConsentProvider/context'

import { hasGlobalPrivacyControl, isAnonymousAnalyticsEnabled } from '../lib/anonymousFlag'

export type AnalyticsStream = 'consent' | 'anonymous' | 'off'

/**
 * Returns false outside the provider as well as before a choice is made, so
 * analytics never fires implicitly. The provider is mounted around the whole
 * frontend layout in production.
 */
export function useAnalyticsConsent(): boolean {
  const consent = useContext(ConsentContext)

  return Boolean(consent?.analyticsEnabled && consent.consent === 'granted')
}

/**
 * Exactly one stream is active. Consent always wins; otherwise the production
 * anonymous stream runs until GPC opts out. The choice is made per view so a
 * later consent decision cannot make the same article count twice.
 */
export function useAnalyticsStream(): AnalyticsStream {
  const consent = useContext(ConsentContext)

  if (consent?.analyticsEnabled && consent.consent === 'granted') return 'consent'
  if (isAnonymousAnalyticsEnabled() && !hasGlobalPrivacyControl()) return 'anonymous'

  return 'off'
}
