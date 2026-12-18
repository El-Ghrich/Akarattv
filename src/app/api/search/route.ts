import { parseSearchRequest } from '@/features/search/lib/searchRequest'
import { searchArticles } from '@/features/search/lib/searchArticles'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' } as const

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const parsed = parseSearchRequest(url.searchParams)

  if (!parsed.ok) {
    return Response.json({ error: parsed.error }, { status: 400, headers: NO_STORE })
  }

  try {
    const results = await searchArticles(parsed.value)
    return Response.json({ results }, { headers: NO_STORE })
  } catch (error) {
    console.error('[api/search] search failed', error)
    return Response.json({ error: 'Search unavailable.' }, { status: 503, headers: NO_STORE })
  }
}
