'use client'

import { useSelection } from '@payloadcms/ui'
import { useState } from 'react'

import { duplicateAdData } from '@/features/ads/lib/adDuplicate'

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

    try {
      for (const id of selectedIDs) {
        const response = await fetch(`/api/ads/${id}?locale=all`, {
          credentials: 'include',
        })
        if (!response.ok) continue

        const { doc } = (await response.json()) as { doc?: Record<string, unknown> }
        if (!doc) continue

        await fetch('/api/ads', {
          body: JSON.stringify(duplicateAdData(doc)),
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        })
      }

      window.location.reload()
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
