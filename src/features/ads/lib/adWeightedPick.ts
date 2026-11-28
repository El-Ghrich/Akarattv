export type Weightable = { weight?: unknown }

/**
 * Deterministic weighted choice: `random` is injected so tests can pin the
 * boundaries. Invalid weights are skipped instead of silently changing the
 * distribution, and the input array is never sorted or mutated.
 */
export function pickAdByWeight<T extends Weightable>(
  ads: readonly T[],
  random: number,
): T | null {
  const candidates = ads
    .map((ad) => ({ ad, weight: Number(ad.weight) }))
    .filter(({ weight }) => Number.isFinite(weight) && weight > 0)

  if (candidates.length === 0) return null

  const total = candidates.reduce((sum, { weight }) => sum + weight, 0)
  const threshold = Number.isFinite(random) ? Math.min(Math.max(random, 0), 1) : 0
  let cursor = 0

  for (const { ad, weight } of candidates) {
    cursor += weight / total
    if (threshold < cursor) return ad
  }

  // Floating-point rounding can land exactly on 1; the final candidate wins.
  return candidates[candidates.length - 1]?.ad ?? null
}
