import { describe, expect, it } from 'vitest'

import { parseSubscribeRequest } from '@/features/newsletter/lib/subscribeRequest'

describe('parseSubscribeRequest', () => {
  it('normalizes a valid request', () => {
    expect(
      parseSubscribeRequest({ email: '  USER@Example.com ', locale: 'fr', source: 'home_newsletter' }),
    ).toEqual({
      ok: true,
      value: { email: 'user@example.com', locale: 'fr', source: 'home_newsletter' },
    })
  })

  it('rejects invalid email and locale', () => {
    expect(parseSubscribeRequest({ email: 'nope', locale: 'fr', source: 'home' }).ok).toBe(false)
    expect(parseSubscribeRequest({ email: 'a@b.com', locale: 'en', source: 'home' }).ok).toBe(false)
  })

  it('defaults source to website', () => {
    expect(parseSubscribeRequest({ email: 'a@b.com', locale: 'ar' })).toEqual({
      ok: true,
      value: { email: 'a@b.com', locale: 'ar', source: 'website' },
    })
  })
})
