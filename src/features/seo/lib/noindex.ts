/**
 * Temporary indexing gate used while the site is being populated.
 *
 * - `SEO_NOINDEX=true` always adds `noindex, nofollow`.
 * - `SEO_NOINDEX=false` always allows indexing, but only makes sense once the
 *   canonical domain is configured.
 * - When the switch is unset, the site stays hidden until
 *   `NEXT_PUBLIC_SERVER_URL` is set. This makes a fresh deployment safe by
 *   default.
 *
 * This module is intentionally free of other imports so both the Next config
 * (build time) and server metadata (render time) can share the same decision.
 */
export const shouldNoindex = (
  env: Record<string, string | undefined> = process.env,
): boolean => {
  const override = env.SEO_NOINDEX?.trim().toLowerCase()

  if (override === 'false') return false

  return override === 'true' || !env.NEXT_PUBLIC_SERVER_URL?.trim()
}
