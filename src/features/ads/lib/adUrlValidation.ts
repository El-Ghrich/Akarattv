/** Ad destinations are always HTTPS, never http or a relative path. */
export function validateHttpsUrl(value: unknown): true | string {
  if (typeof value !== 'string' || !value.trim()) {
    return 'Enter an HTTPS destination URL.'
  }

  try {
    const url = new URL(value.trim())

    if (url.protocol !== 'https:' || !url.hostname) {
      return 'Destination URL must use HTTPS.'
    }

    return true
  } catch {
    return 'Enter a valid HTTPS destination URL.'
  }
}
