import { getPayload } from 'payload'

import config from '@/payload.config'
import type { SubscribeRequest } from './subscribeRequest'

export type SubscribeResult = { ok: true }

// Room for future Resend integration (confirmation/campaign sends).
// Intentionally not implemented yet.
export async function subscribeToNewsletter(input: SubscribeRequest): Promise<SubscribeResult> {
  const payload = await getPayload({ config })

  const existing = await payload.find({
    collection: 'newsletter-subscribers',
    limit: 1,
    overrideAccess: true,
    where: { email: { equals: input.email } },
  })

  const doc = existing.docs[0] as { id: number | string } | undefined
  if (doc) {
    await payload.update({
      collection: 'newsletter-subscribers',
      id: doc.id,
      data: {
        locale: input.locale,
        source: input.source,
        status: 'subscribed',
      },
      overrideAccess: true,
    })
    return { ok: true }
  }

  await payload.create({
    collection: 'newsletter-subscribers',
    data: {
      email: input.email,
      locale: input.locale,
      source: input.source,
      status: 'subscribed',
      subscribedAt: new Date().toISOString(),
    },
    overrideAccess: true,
  })

  return { ok: true }
}
