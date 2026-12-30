import type { PayloadHandler, PayloadRequest } from 'payload'

import { withMimeExtension } from './media'

/** Endpoint registered by @payloadcms/storage-s3 when `clientUploads` is enabled. */
export const CLIENT_UPLOAD_ENDPOINT = 'storage-s3-generate-signed-url'

type ConfigWithEndpoints = {
  endpoints?: Array<{ handler: PayloadHandler; path: string }>
}

/**
 * Normalizes extensionless filenames before Payload signs the R2 PUT URL and
 * creates the client-upload receipt.
 *
 * Admin uploads go straight from the browser to R2: `@payloadcms/ui` asks this
 * endpoint for a presigned URL with `file.name`, and the S3 client handler then
 * calls `updateFilename` with the `filename` returned here. Normalizing at this
 * single point keeps the R2 object key, the signed receipt, `doc.filename`, and
 * every generated URL in sync — a server-side `beforeChange` rename would break
 * the receipt check and leave the object under the old key.
 */
export const withFilenameExtensionOnSignedURL = <T extends ConfigWithEndpoints>(config: T): T => {
  const endpoint = config.endpoints?.find((candidate) => candidate.path === CLIENT_UPLOAD_ENDPOINT)

  if (!endpoint) return config

  const original: PayloadHandler = endpoint.handler

  endpoint.handler = (async (req: PayloadRequest) => {
    if (typeof req.json !== 'function') return original(req)

    const parseJSON: () => Promise<unknown> = req.json.bind(req)
    req.json = (async () => {
      const body = await parseJSON()

      if (!body || typeof body !== 'object') return body

      const { filename, mimeType } = body as { filename?: unknown; mimeType?: unknown }
      if (typeof filename !== 'string' || typeof mimeType !== 'string') return body

      const normalized = withMimeExtension(filename, mimeType)

      return normalized === filename ? body : { ...body, filename: normalized }
    }) as PayloadRequest['json']

    try {
      return await original(req)
    } finally {
      // The request object is local to this endpoint call, but restoring keeps
      // the wrapper well-behaved if the handler is ever reused.
      req.json = parseJSON as PayloadRequest['json']
    }
  }) as PayloadHandler

  return config
}
