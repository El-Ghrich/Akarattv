import { readFile } from 'node:fs/promises'
import path from 'node:path'

import type { PayloadHandler, PayloadRequest } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { Media } from '@/collections/Media'
import {
  CLIENT_UPLOAD_ENDPOINT,
  withFilenameExtensionOnSignedURL,
} from '@/shared/lib/clientUploadFilename'

const readProjectFile = (relativePath: string) =>
  readFile(path.join(process.cwd(), relativePath), 'utf8')

const makeSignedURLConfig = () => {
  let seenBody: unknown
  const originalHandler = vi.fn(async (req: PayloadRequest) => {
    seenBody = await req.json?.()
    return Response.json({ ok: true })
  })

  const config = {
    endpoints: [
      {
        handler: originalHandler as unknown as PayloadHandler,
        method: 'post',
        path: CLIENT_UPLOAD_ENDPOINT,
      },
    ],
  }

  return { config, originalHandler, getSeenBody: () => seenBody }
}

const makeRequest = (body: unknown) =>
  ({
    json: vi.fn(async () => body),
  }) as unknown as PayloadRequest

describe('withFilenameExtensionOnSignedURL', () => {
  it('appends a mime-derived extension to extensionless filenames before signing', async () => {
    const { config, getSeenBody } = makeSignedURLConfig()
    const wrapped = withFilenameExtensionOnSignedURL(config)
    await wrapped.endpoints[0]?.handler(
      makeRequest({
        filename: 'مشروع الضحى بطنجة',
        mimeType: 'image/jpeg',
      }),
    )

    expect(getSeenBody()).toEqual({
      filename: 'مشروع الضحى بطنجة.jpg',
      mimeType: 'image/jpeg',
    })
  })

  it('preserves filenames that already have an extension', async () => {
    const { config, getSeenBody } = makeSignedURLConfig()
    const wrapped = withFilenameExtensionOnSignedURL(config)
    const body = { filename: 'photo.png', mimeType: 'image/png' }
    await wrapped.endpoints[0]?.handler(makeRequest(body))

    expect(getSeenBody()).toEqual(body)
  })

  it('leaves malformed payloads to the original handler', async () => {
    const { config, getSeenBody } = makeSignedURLConfig()
    const wrapped = withFilenameExtensionOnSignedURL(config)

    await wrapped.endpoints[0]?.handler(makeRequest({ filename: 'photo' }))
    expect(getSeenBody()).toEqual({ filename: 'photo' })
  })

  it('ignores configs without the S3 signed-URL endpoint', () => {
    const config = { endpoints: [] }
    expect(withFilenameExtensionOnSignedURL(config)).toBe(config)
  })

  it('wraps the signed-URL endpoint in the Payload config', async () => {
    const config = await readProjectFile('src/payload.config.ts')

    expect(config).toContain('withFilenameExtensionOnSignedURL(')
  })
})

describe('Media.beforeOperation', () => {
  const hook = Media.hooks?.beforeOperation?.[0]

  it('normalizes server-mediated uploads before Payload derives the storage key', () => {
    expect(hook).toBeTypeOf('function')
    const req = {
      file: { mimetype: 'image/jpeg', name: 'تهنئة الخلفيوي' },
    } as unknown as PayloadRequest

    hook?.({ args: {}, collection: Media, context: {}, operation: 'create', req } as never)
    expect(req.file?.name).toBe('تهنئة الخلفيوي.jpg')
  })

  it('does not touch client uploads, whose receipt already binds the filename', () => {
    const req = {
      file: { clientUploadContext: { prefix: 'media' }, mimetype: 'image/jpeg', name: 'photo' },
    } as unknown as PayloadRequest

    hook?.({ args: {}, collection: Media, context: {}, operation: 'create', req } as never)
    expect(req.file?.name).toBe('photo')
  })

  it('does not touch metadata-only updates without an incoming file', () => {
    const req = {} as unknown as PayloadRequest

    expect(() =>
      hook?.({ args: {}, collection: Media, context: {}, operation: 'update', req } as never),
    ).not.toThrow()
  })
})
