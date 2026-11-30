const SQL_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * Schema names come from configuration. Validate them before interpolation so
 * a bad value can never turn into injected SQL.
 */
export function analyticsSchemaName(value = process.env.ANALYTICS_SCHEMA ?? 'public') {
  const name = value.trim()

  if (!SQL_IDENTIFIER.test(name)) {
    throw new Error('ANALYTICS_SCHEMA may only contain letters, digits and underscores.')
  }

  return { name, quoted: `"${name}"` }
}
