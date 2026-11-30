// Any setup scripts you might need go here

// Load .env files
import 'dotenv/config'

// Tests must never touch the production analytics schema. When no dedicated
// analytics URL is configured locally, use the test Postgres connection with a
// test-only schema instead.
if (!process.env.ANALYTICS_DATABASE_URL && process.env.DATABASE_URL) {
  process.env.ANALYTICS_DATABASE_URL = process.env.DATABASE_URL
}

if (!process.env.ANALYTICS_SCHEMA) {
  process.env.ANALYTICS_SCHEMA = 'analytics_test'
}
