import { resendAdapter } from '@payloadcms/email-resend'

import { readResendEmailConfig, type EmailEnv, type ResendEmailConfig } from './resendConfig'

/**
 * Payload email adapter. Newsletter sending can reuse `readResendEmailConfig`
 * later without introducing a second source of truth for Resend settings.
 */
export function createResendEmailAdapter(
  env: EmailEnv = process.env,
): ReturnType<typeof resendAdapter> | undefined {
  const config: ResendEmailConfig | null = readResendEmailConfig(env)
  if (!config) return undefined

  return resendAdapter(config)
}
