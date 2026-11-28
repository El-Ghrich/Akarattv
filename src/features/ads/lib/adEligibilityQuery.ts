import type { Locale } from '@/i18n/routing'
import type { AdSlotKey } from '@/features/ads/content/adsRegistry'

export type AdEligibilityQueryInput = {
  categoryIDs?: readonly (number | string)[]
  locale: Locale
  now: Date
  slot: AdSlotKey
}

type Condition = Record<string, unknown>
type Where = { and: unknown[] }

const isEmpty = (value: readonly (number | string)[] | undefined): boolean =>
  !value || value.length === 0

/**
 * Eligibility is a query, not a job. A ad never flips status because the clock
 * passed a date: the window is evaluated against `now` on every fetch.
 */
export function buildAdEligibilityWhere({
  categoryIDs,
  locale,
  now,
  slot,
}: AdEligibilityQueryInput): Where {
  const timestamp = now.toISOString()
  const clauses: unknown[] = [
    { 'identity.status': { equals: 'active' } },
    { 'identity.slot': { equals: slot } },
    { 'delivery.startDate': { less_than_equal: timestamp } },
    { 'delivery.endDate': { greater_than_equal: timestamp } },
    {
      or: [
        { 'targeting.locale': { exists: false } },
        { 'targeting.locale': { equals: locale } },
      ],
    },
  ]

  const categoryClause: Condition = isEmpty(categoryIDs)
    ? { 'targeting.categories': { exists: false } }
    : {
        or: [
          { 'targeting.categories': { exists: false } },
          { 'targeting.categories': { in: [...(categoryIDs ?? [])] } },
        ],
      }

  clauses.push(categoryClause)

  return { and: clauses }
}
