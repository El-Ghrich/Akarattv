import { describe, expect, it } from 'vitest'

import { Users } from '@/collections/Users'

describe('admin auth token lifetime', () => {
  it('expires admin session tokens after 4 hours', () => {
    const auth = Users.auth as { tokenExpiration?: number } | undefined

    expect(auth?.tokenExpiration).toBe(4 * 60 * 60)
  })
})
