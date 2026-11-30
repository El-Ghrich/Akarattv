import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Pool } from 'pg'

import { analyticsSchemaName } from './identifiers'

const modulePath = import.meta.url.startsWith('file:')
  ? fileURLToPath(import.meta.url)
  : path.resolve(process.cwd(), 'src/features/analytics/server/migrate.ts')

/**
 * Applies the analytics schema to the separate Neon database. This is
 * deliberately independent of Payload's migration runner.
 */
export async function migrateAnalytics(pool: Pool, schema = process.env.ANALYTICS_SCHEMA ?? 'public') {
  const { quoted } = analyticsSchemaName(schema)
  const sql = await readFile(path.join(path.dirname(modulePath), 'schema.sql'), 'utf8')
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    await client.query(`CREATE SCHEMA IF NOT EXISTS ${quoted}`)
    await client.query(`SET LOCAL search_path TO ${quoted}`)
    await client.query(sql)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
