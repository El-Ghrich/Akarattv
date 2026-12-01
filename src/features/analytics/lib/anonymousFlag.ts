/** Build-time flag: anonymous measurement is enabled only in production builds. */
export function isAnonymousAnalyticsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED === 'true'
}

/** GPC is an opt-out signal, not a preference stored in analytics. */
export function hasGlobalPrivacyControl(): boolean {
  if (typeof navigator === 'undefined') return false

  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
}

export function gpcHeaderOptedOut(headers: Headers): boolean {
  return headers.get('sec-gpc') === '1'
}
