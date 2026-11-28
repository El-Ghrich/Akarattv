import { describe, expect, it } from 'vitest'

import { validateHttpsUrl } from '@/features/ads/lib/adUrlValidation'

describe('validateHttpsUrl', () => {
  it('accepts https URLs', () => {
    const valid = [
      'https://example.com',
      'https://example.com/articles/salam?ref=admin#top',
      'https://sub.example.com:8443/path',
      '  https://example.com  ',
    ]

    for (const value of valid) expect(validateHttpsUrl(value)).toBe(true)
  })

  it('rejects http and protocol-relative URLs', () => {
    const invalid = [
      'http://example.com',
      'HTTP://example.com',
      '//example.com',
      'example.com',
    ]

    for (const value of invalid) expect(String(validateHttpsUrl(value))).toMatch(/https/i)
  })

  it('rejects non-http schemes and local paths', () => {
    const invalid = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'mailto:editor@example.com',
      '/articles/salam',
      '../articles',
    ]

    for (const value of invalid) {
      expect(typeof validateHttpsUrl(value)).toBe('string')
    }
  })

  it('rejects malformed https URLs', () => {
    const invalid = [
      'https://',
      'https:// example.com',
      'https://example .com',
      'https://example.com:bad',
    ]

    for (const value of invalid) {
      expect(typeof validateHttpsUrl(value)).toBe('string')
    }
  })

  it('rejects empty and non-string values', () => {
    for (const value of ['', '   ', null, undefined, 42]) {
      expect(typeof validateHttpsUrl(value)).toBe('string')
    }
  })

  it('returns a message that tells the editor HTTPS is required', () => {
    const result = validateHttpsUrl('http://example.com')

    expect(String(result).toLowerCase()).toContain('https')
    expect(String(result).length).toBeGreaterThan('https'.length)
  })
})
