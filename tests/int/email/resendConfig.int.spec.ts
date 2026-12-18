import { describe, expect, it } from 'vitest'

import { readResendEmailConfig } from '@/features/email/lib/resendConfig'

describe('readResendEmailConfig', () => {
  it('returns a trimmed config with the default from name', () => {
    expect(
      readResendEmailConfig({
        RESEND_API_KEY: '  re_test_key  ',
        RESEND_FROM_ADDRESS: '  no-reply@akarattv.ma  ',
      }),
    ).toEqual({
      apiKey: 're_test_key',
      defaultFromAddress: 'no-reply@akarattv.ma',
      defaultFromName: 'Akarat TV',
      overrideRecipientAddress: undefined,
    })
  })

  it('uses explicit from name and staging recipient override', () => {
    expect(
      readResendEmailConfig({
        RESEND_API_KEY: 're_test_key',
        RESEND_FROM_ADDRESS: 'no-reply@akarattv.ma',
        RESEND_FROM_NAME: '  Akarat TV Admin  ',
        RESEND_OVERRIDE_RECIPIENT_ADDRESS: '  test@example.com  ',
      }),
    ).toEqual({
      apiKey: 're_test_key',
      defaultFromAddress: 'no-reply@akarattv.ma',
      defaultFromName: 'Akarat TV Admin',
      overrideRecipientAddress: 'test@example.com',
    })
  })

  it('returns null when required settings are missing or invalid', () => {
    expect(readResendEmailConfig({ RESEND_FROM_ADDRESS: 'no-reply@akarattv.ma' })).toBeNull()
    expect(readResendEmailConfig({ RESEND_API_KEY: 're_test_key' })).toBeNull()
    expect(
      readResendEmailConfig({ RESEND_API_KEY: 're_test_key', RESEND_FROM_ADDRESS: 'invalid' }),
    ).toBeNull()
  })
})
