import type { AfterErrorHook } from 'payload'

import { isAdminValidationError } from './adminErrors'

type RecordData = Record<string, unknown>

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordData)
    : {}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const hasAdminRole = (user: unknown): boolean => {
  const roles = asRecord(user).roles
  const values = Array.isArray(roles) ? roles : [roles]

  return values.some((role) => ['admin', 'editor'].includes(text(role)))
}

const alreadyDetailed = (result: RecordData): boolean => {
  const errors = Array.isArray(result.errors) ? result.errors : []

  return errors.some((entry) => {
    const item = asRecord(entry)
    const nested = asRecord(item.data).errors

    return (
      (Array.isArray(nested) && nested.length > 0) ||
      (Boolean(text(item.message)) && text(item.message) !== 'Something went wrong.')
    )
  })
}

/**
 * Payload hides 500 details from responses by design. Editors still need to
 * know what failed, so authenticated admin operations get a readable error
 * attached to the fields toast. Anonymous traffic keeps Payload's safe
 * generic message, and validation errors are left alone because Payload has
 * already formatted every field path.
 */
export const adminErrorHook: AfterErrorHook = ({ collection, error, req, result }) => {
  if (!hasAdminRole(asRecord(req).user)) return
  if (isAdminValidationError(error)) return
  if (result && alreadyDetailed(result)) return

  const message = text(asRecord(error).message)
  if (!message) return

  const config = asRecord(collection)
  const label = text(asRecord(config.labels).singular) || text(config.slug)
  const name = text(asRecord(error).name)

  return {
    response: {
      ...result,
      errors: [
        {
          ...(name ? { name } : {}),
          message: label ? `${label}: ${message}` : message,
        },
      ],
    },
  }
}
