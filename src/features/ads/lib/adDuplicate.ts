const SYSTEM_FIELDS = ['createdAt', 'id', 'siblings', 'updatedAt'] as const

/**
 * Renewal copies keep the configuration but never the schedule or identity of
 * the original document. Dates are cleared so the editor chooses the new run.
 */
export function duplicateAdData<T extends Record<string, unknown>>(ad: T): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...ad }

  for (const field of SYSTEM_FIELDS) delete copy[field]

  const name = typeof ad.internalName === 'string' ? ad.internalName.trim() : ''
  copy.internalName = name.endsWith(' (copy)') ? name : `${name || 'Ad'} (copy)`

  copy.status = 'draft'
  copy.startDate = undefined
  copy.endDate = undefined

  return copy
}
