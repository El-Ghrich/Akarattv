const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const DEFAULT_RESEND_FROM_NAME = 'Akarat TV'

export type ResendEmailConfig = {
  apiKey: string
  defaultFromAddress: string
  defaultFromName: string
  /** Optional staging-only override; leave empty in production. */
  overrideRecipientAddress?: string
}

export type EmailEnv = Record<string, string | undefined>

const readTrimmed = (env: EmailEnv, key: string): string | undefined => {
  const value = env[key]?.trim()
  return value || undefined
}

/**
 * Shared Resend settings for Payload auth emails and future transactional mail.
 * Returns null when not configured so local/CI builds keep Payload's default
 * no-email behavior instead of attempting failed sends.
 */
export function readResendEmailConfig(env: EmailEnv = process.env): ResendEmailConfig | null {
  const apiKey = readTrimmed(env, 'RESEND_API_KEY')
  const defaultFromAddress = readTrimmed(env, 'RESEND_FROM_ADDRESS')

  if (!apiKey || !defaultFromAddress || !EMAIL_RE.test(defaultFromAddress)) return null

  return {
    apiKey,
    defaultFromAddress,
    defaultFromName: readTrimmed(env, 'RESEND_FROM_NAME') ?? DEFAULT_RESEND_FROM_NAME,
    overrideRecipientAddress: readTrimmed(env, 'RESEND_OVERRIDE_RECIPIENT_ADDRESS'),
  }
}
