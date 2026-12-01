import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

describe('analytics documentation', () => {
  it('documents both streams, GPC, the production flag and consented-only uniques', async () => {
    const document = await readFile(path.join(process.cwd(), 'docs', 'analytics.md'), 'utf8')

    for (const phrase of [
      'analytics_anonymous_events',
      'analytics_anonymous_daily',
      'Sec-GPC: 1',
      'NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED',
      'consented-only',
      'anonymous counts are events',
      'Legal review',
      '2026-09-20',
    ]) {
      expect(document).toContain(phrase)
    }
  })
})
