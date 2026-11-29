'use client'

import { toast, useSelection } from '@payloadcms/ui'
import { useState } from 'react'

import { duplicateAdData } from '@/features/ads/lib/adDuplicate'
import { readAdminError } from '@/shared/lib/adminErrors'

/**
 * List-view action for renewals. It uses the same duplication helper as the
 * server-side tests so the copied document follows the editorial contract.
 */
export function DuplicateAdAction() {
  const { selectedIDs } = useSelection()
  const [busy, setBusy] = useState(false)

  const duplicate = async () => {
    if (!selectedIDs.length || busy) return

    setBusy(true)

    const failures: string[] = []

    try {
      for (const id of selectedIDs) {
        try {
          const response = await fetch(`/api/ads/${id}?locale=all`, {
            credentials: 'include',
          })
          if (!response.ok) {
            failures.push(`Ad ${id}: ${await readAdminError(response, 'Could not load ad.')}`)
            continue
          }

          const { doc } = (await response.json()) as { doc?: Record<string, unknown> }
          if (!doc) {
            failures.push(`Ad ${id}: the response did not contain an ad.`)
            continue
          }

          const created = await fetch('/api/ads', {
            body: JSON.stringify(duplicateAdData(doc)),
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          })

          if (!created.ok) {
            failures.push(`Ad ${id}: ${await readAdminError(created, 'Could not duplicate ad.')}`)
          }
        } catch (error) {
          failures.push(`Ad ${id}: ${error instanceof Error ? error.message : 'Unexpected error.'}`)
        }
      }

      for (const failure of failures) toast.error(failure)
      if (failures.length === 0) window.location.reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <button disabled={busy || selectedIDs.length === 0} onClick={duplicate} type="button">
      {busy ? 'Duplicating…' : 'Duplicate'}
    </button>
  )
}
