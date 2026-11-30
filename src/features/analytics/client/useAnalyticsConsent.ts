'use client'

import { useContext } from 'react'

import { ConsentContext } from '@/features/consent/components/ConsentProvider/context'

/**
 * Returns false outside the provider as well as before a choice is made, so
 * analytics never fires implicitly. The provider is mounted around the whole
 * frontend layout in production.
 */
export function useAnalyticsConsent(): boolean {
  const consent = useContext(ConsentContext)

  return Boolean(consent?.analyticsEnabled && consent.consent === 'granted')
}
