// Any setup scripts you might need go here

// Load .env files
import 'dotenv/config'

/**
 * Tests must never write to the production R2 bucket. Clearing the credentials
 * here disables `s3Storage` in payload.config.ts, so Payload falls back to its
 * local disk storage (the gitignored `/media` directory). Dev and production
 * still load the real R2 variables normally.
 */
delete process.env.R2_ACCOUNT_ID
delete process.env.R2_ACCESS_KEY_ID
delete process.env.R2_BUCKET
delete process.env.R2_PUBLIC_URL
delete process.env.R2_SECRET_ACCESS_KEY

// Tests must never touch the production analytics schema. When no dedicated
// analytics URL is configured locally, use the test Postgres connection with a
// test-only schema instead.
if (!process.env.ANALYTICS_DATABASE_URL && process.env.DATABASE_URL) {
  process.env.ANALYTICS_DATABASE_URL = process.env.DATABASE_URL
}

if (!process.env.ANALYTICS_SCHEMA) {
  process.env.ANALYTICS_SCHEMA = 'analytics_test'
}
