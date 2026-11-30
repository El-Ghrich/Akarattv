import { describe, expect, it } from 'vitest'

import { deviceClassFromWidth, referrerTypeFrom } from '@/features/analytics/client/context'

describe('client analytics context', () => {
  it('classifies viewport width without sending a user agent', () => {
    expect(deviceClassFromWidth(375)).toBe('mobile')
    expect(deviceClassFromWidth(768)).toBe('tablet')
    expect(deviceClassFromWidth(1024)).toBe('desktop')
    expect(deviceClassFromWidth(Number.NaN)).toBe('mobile')
  })

  it('classifies referrers without keeping the raw URL', () => {
    expect(referrerTypeFrom('', 'https://akarattv.example')).toBe('direct')
    expect(referrerTypeFrom('https://www.google.com/search?q=test', 'https://akarattv.example')).toBe(
      'search',
    )
    expect(referrerTypeFrom('https://m.facebook.com/post', 'https://akarattv.example')).toBe('social')
    expect(referrerTypeFrom('https://blog.akarattv.example/fr', 'https://akarattv.example')).toBe(
      'internal',
    )
    expect(referrerTypeFrom('https://news.example.org/story', 'https://akarattv.example')).toBe(
      'other',
    )
    expect(referrerTypeFrom('not a url', 'https://akarattv.example')).toBe('other')
  })
})
