/**
 * One error contract for every admin-facing surface.
 *
 * Payload's form understands `errors[].data.errors`, where each entry has a
 * `path` and a `message`. Custom routes cannot just return `{ error }`: the
 * form falls back to the HTTP status text, which is where "Bad Request" comes
 * from. These helpers keep field errors, readable summaries, and a safe
 * fallback in the same place so every collection and custom action behaves
 * the same way.
 */

export type AdminFieldError = {
  field: string
  message: string
}

export type AdminErrorContext = {
  status?: number
  statusText?: string
}

type RecordData = Record<string, unknown>

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as RecordData)
    : {}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const entriesOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export function isAdminValidationError(error: unknown): boolean {
  return text(asRecord(error).name) === 'ValidationError'
}

/** Reads `error.data.errors` from Payload's aggregated validation errors. */
export function adminFieldErrors(error: unknown): AdminFieldError[] {
  const raw = entriesOf(asRecord(asRecord(error).data).errors)
  const seen = new Set<string>()

  return raw.flatMap((entry) => {
    const item = asRecord(entry)
    const field = text(item.path ?? item.field)
    const message = text(item.message)

    // One inline error per field: a second message on the same path would
    // overwrite the first in Payload's form state and confuse the editor.
    if (!field || !message || seen.has(field)) return []
    seen.add(field)

    return [{ field, message }]
  })
}

/** Body understood by Payload's form and by every custom admin component. */
export function adminValidationBody({
  details,
  fallbackMessage,
}: {
  details: AdminFieldError[]
  fallbackMessage: string
}) {
  const summary = details.map(({ field, message }) => `${field}: ${message}`).join('; ')
  const error = summary
    ? `${fallbackMessage.replace(/[.:]\s*$/, '')}: ${summary}`
    : fallbackMessage

  return {
    details,
    error,
    // `errors[].message` is the toast; `errors[].data.errors` puts the same
    // messages on the exact fields. There is deliberately no top-level
    // `message`: Payload shows that toast alone and skips inline field errors.
    errors: [
      {
        message: error,
        ...(details.length
          ? {
              data: {
                errors: details.map(({ field, message }) => ({
                  message: `${field}: ${message}`,
                  path: field,
                })),
              },
            }
          : {}),
      },
    ],
  }
}

const unique = (parts: string[]): string[] => {
  const seen = new Set<string>()

  return parts.filter((part) => {
    if (!part || seen.has(part)) return false
    seen.add(part)

    return true
  })
}

/**
 * Turns any error response into the message an editor actually needs:
 * field-level details first, then a real API message, then status text.
 */
export function formatAdminError(
  body: unknown,
  fallbackMessage: string,
  context: AdminErrorContext = {},
): string {
  const record = asRecord(body)
  const fieldParts: string[] = []
  const messageParts: string[] = []
  const topLevelMessage = text(record.error) || text(record.message)

  if (topLevelMessage) messageParts.push(topLevelMessage)

  for (const entry of [...entriesOf(record.errors), ...entriesOf(record.details)]) {
    const item = asRecord(entry)
    const nested = entriesOf(asRecord(item.data).errors)
    let hasNestedFieldError = false

    for (const nestedEntry of nested) {
      const nestedItem = asRecord(nestedEntry)
      const field = text(nestedItem.path ?? nestedItem.field)
      const message = text(nestedItem.message)
      if (!message) continue

      hasNestedFieldError = true
      fieldParts.push(field ? `${field}: ${message}` : message)
    }

    const field = text(item.field ?? item.path)
    const message = text(item.message)

    if (field && message) {
      fieldParts.push(`${field}: ${message}`)
    } else if (message && !hasNestedFieldError) {
      messageParts.push(message)
    }
  }

  const parts = unique(fieldParts.length ? fieldParts : messageParts)
  if (parts.length) return parts.join(' · ')

  const status = [context.status, context.statusText]
    .filter((part) => part !== undefined && part !== '')
    .join(' ')

  return status ? `${fallbackMessage} (${status})` : fallbackMessage
}

export async function readAdminError(response: Response, fallbackMessage: string): Promise<string> {
  let body: unknown

  try {
    body = await response.json()
  } catch {
    body = undefined
  }

  return formatAdminError(body, fallbackMessage, {
    status: response.status,
    statusText: response.statusText,
  })
}
