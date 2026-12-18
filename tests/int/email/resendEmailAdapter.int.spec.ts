import { beforeEach, describe, expect, it, vi } from 'vitest'

const { resendAdapter } = vi.hoisted(() => ({
  resendAdapter: vi.fn(() => ({ name: 'resend' })),
}))

vi.mock('@payloadcms/email-resend', () => ({ resendAdapter }))

import { createResendEmailAdapter } from '@/features/email/lib/resendEmailAdapter'

describe('createResendEmailAdapter', () => {
  beforeEach(() => {
    resendAdapter.mockClear()
  })

  it('creates the Payload adapter from env', () => {
    expect(
      createResendEmailAdapter({
        RESEND_API_KEY: 're_test_key',
        RESEND_FROM_ADDRESS: 'no-reply@akarattv.ma',
      }),
    ).toEqual({ name: 'resend' })

    expect(resendAdapter).toHaveBeenCalledWith({
      apiKey: 're_test_key',
      defaultFromAddress: 'no-reply@akarattv.ma',
      defaultFromName: 'Akarat TV',
      overrideRecipientAddress: undefined,
    })
  })

  it('returns undefined when email is not configured', () => {
    expect(createResendEmailAdapter({})).toBeUndefined()
    expect(resendAdapter).not.toHaveBeenCalled()
  })
})
