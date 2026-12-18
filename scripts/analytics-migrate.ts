import 'dotenv/config'

import { Pool } from 'pg'

import { migrateAnalytics } from '../src/features/analytics/server/migrate'

// Prefer a direct (non-pooler) connection for migrations when provided.
const connectionString =
  process.env.ANALYTICS_DATABASE_DIRECT_URL ?? process.env.ANALYTICS_DATABASE_URL

if (!connectionString) {
  throw new Error(
    'ANALYTICS_DATABASE_URL is not set. Add the analytics Postgres URL to .env (Supabase/Neon/local).',
  )
}

const pool = new Pool({ connectionString })

try {
  await migrateAnalytics(pool)
  console.log(`Analytics schema ready: ${process.env.ANALYTICS_SCHEMA ?? 'public'}`)
} finally {
  await pool.end()
}
