const MIME_EXTENSIONS: Record<string, string> = {
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const IMAGE_EXTENSION = /\.(avif|gif|jpe?g|png|webp)(?:[?#]|$)/i
const WEBP_EXTENSION = /\.webp(?:[?#]|$)/i

/** Largest generated derivative first: highest quality that still has an extension. */
const SIZE_ORDER = ['large', 'medium', 'small', 'thumbnail'] as const

export type MediaImageSource = {
  url?: null | string
  sizes?: null | Partial<
    Record<(typeof SIZE_ORDER)[number], { url?: null | string } | null | undefined>
  >
}

/**
 * Canonical file extension for a supported image MIME type (without the dot).
 * Returns undefined for unknown types so uploads are never given a fake suffix.
 */
export const mimeExtension = (mimeType?: null | string): string | undefined => {
  if (typeof mimeType !== 'string' || !mimeType) return undefined

  const essence = mimeType.split(';')[0]?.trim().toLowerCase()

  return essence ? MIME_EXTENSIONS[essence] : undefined
}

/**
 * Appends the MIME-derived extension when an upload has no filename extension.
 *
 * Vercel's image optimizer rejects extensionless remote URLs with
 * `OPTIMIZED_EXTERNAL_IMAGE_REQUEST_UNAUTHORIZED` even when the origin returns
 * 200 with a valid `Content-Type`. Every image this site accepts is a raster
 * format with a known extension, so deriving it from the MIME type keeps the
 * R2 key, `doc.filename`, `doc.url`, and generated size URLs consistent.
 */
export const withMimeExtension = (filename: string, mimeType?: null | string): string => {
  const trimmed = filename.trim()
  if (!trimmed) return trimmed

  const lastSlash = trimmed.lastIndexOf('/')
  const dot = trimmed.lastIndexOf('.')
  if (dot > lastSlash + 1 && dot < trimmed.length - 1) return trimmed

  const extension = mimeExtension(mimeType)

  return extension ? `${trimmed}.${extension}` : trimmed
}

/**
 * Chooses the `<Image src>` for a Payload media document.
 *
 * Generated derivatives are always WebP with a `.webp` suffix, so preferring
 * the largest one avoids extensionless originals in Vercel's image optimizer
 * AND transfers less data. Falls back to another extensioned size URL, then to
 * the original URL for documents that predate the derivative pipeline or have
 * no generated sizes (e.g. animated GIFs).
 */
export const imageOptimizationSrc = (media?: null | MediaImageSource): string | undefined => {
  if (!media) return undefined

  for (const size of SIZE_ORDER) {
    const url = media.sizes?.[size]?.url
    if (url && WEBP_EXTENSION.test(url)) return url
  }

  for (const size of SIZE_ORDER) {
    const url = media.sizes?.[size]?.url
    if (url && IMAGE_EXTENSION.test(url)) return url
  }

  return media.url ?? undefined
}
