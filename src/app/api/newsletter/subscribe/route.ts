import { parseSubscribeRequest } from '@/features/newsletter/lib/subscribeRequest'
import { subscribeToNewsletter } from '@/features/newsletter/lib/subscribeToNewsletter'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' } as const

export async function POST(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400, headers: NO_STORE })
  }

  const parsed = parseSubscribeRequest(body)
  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400, headers: NO_STORE })
  }

  try {
    await subscribeToNewsletter(parsed.value)
    return Response.json({ ok: true }, { headers: NO_STORE })
  } catch (error) {
    console.error('[api/newsletter/subscribe] failed', error)
    return Response.json({ error: 'Subscription unavailable.' }, { status: 503, headers: NO_STORE })
  }
}
