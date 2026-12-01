import type { Payload } from 'payload'

import type { ValidatedEvent } from '../types'

export type EntityReference = Pick<ValidatedEvent, 'entityType' | 'entityId'>

export const entityKey = (event: EntityReference): string =>
  `${event.entityType}:${event.entityId}`

const payloadID = (value: string): number | string => (/^\d+$/.test(value) ? Number(value) : value)

const uniqueIDs = (events: readonly EntityReference[], entityType: EntityReference['entityType']) =>
  [
    ...new Set(
      events.filter((event) => event.entityType === entityType).map((event) => event.entityId),
    ),
  ].map(payloadID)

/**
 * Verifies referenced documents in two batched queries. Articles must be
 * published; ads only need to exist. Access is overridden because the client
 * never supplies a bearer token for beacon requests.
 */
export async function findValidEntityKeys(
  payload: Payload,
  events: readonly EntityReference[],
): Promise<Set<string>> {
  const adIDs = uniqueIDs(events, 'ad')
  const articleIDs = uniqueIDs(events, 'article')
  const valid = new Set<string>()

  const [ads, articles] = await Promise.all([
    adIDs.length
      ? payload.find({
          collection: 'ads',
          depth: 0,
          limit: adIDs.length,
          locale: 'all',
          overrideAccess: true,
          where: { id: { in: adIDs } } as never,
        })
      : undefined,
    articleIDs.length
      ? payload.find({
          collection: 'articles',
          depth: 0,
          limit: articleIDs.length,
          locale: 'all',
          overrideAccess: true,
          where: {
            and: [{ id: { in: articleIDs } }, { _status: { equals: 'published' } }],
          } as never,
        })
      : undefined,
  ])

  for (const doc of ads?.docs ?? []) valid.add(`ad:${String(doc.id)}`)
  for (const doc of articles?.docs ?? []) valid.add(`article:${String(doc.id)}`)

  return valid
}
