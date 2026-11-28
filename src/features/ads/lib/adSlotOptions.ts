import type { AdSlotDefinition } from '@/features/ads/content/types'

export type SlotOption = {
  label: Record<string, string>
  value: string
}

/**
 * Payload select options are derived from the ad registry so adding a slot in
 * one place also adds it to the admin picker. Keys are permanent and stay as
 * the stored values; labels are whatever the registry declares for each UI
 * language.
 */
export function buildSlotOptions<
  T extends Record<string, Pick<AdSlotDefinition, 'key' | 'label'>>,
>(registry: T): SlotOption[] {
  return Object.values(registry).map((slot) => ({
    label: slot.label,
    value: slot.key,
  }))
}
