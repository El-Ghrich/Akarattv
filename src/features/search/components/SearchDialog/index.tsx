'use client'

import { useEffect, useRef, useState } from 'react'

import { SearchIcon } from '@/shared/ui/icons'
import type { Locale } from '@/i18n/routing'
import { useDebouncedValue } from '@/features/search/client/useDebouncedValue'
import { buildSearchRequestUrl, SEARCH_MIN_QUERY_LENGTH } from '@/features/search/lib/searchRequest'
import type { SearchArticleResult } from '@/features/search/lib/searchArticles'

type SearchDialogProps = {
  locale: Locale
  labels: {
    close: string
    noResults: string
    placeholder: string
    title: string
  }
}

type SearchResponse = { results?: SearchArticleResult[] }

export function SearchDialog({ locale, labels }: SearchDialogProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchArticleResult[]>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const debouncedQuery = useDebouncedValue(query.trim(), 300)

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    if (!open || debouncedQuery.length < SEARCH_MIN_QUERY_LENGTH) {
      setResults([])
      setLoading(false)
      return
    }

    const controller = new AbortController()
    setLoading(true)

    void fetch(buildSearchRequestUrl({ locale, q: debouncedQuery }), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('search failed')
        const body = (await response.json()) as SearchResponse
        setResults(Array.isArray(body.results) ? body.results : [])
      })
      .catch((error: unknown) => {
        if ((error as { name?: string }).name === 'AbortError') return
        setResults([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [debouncedQuery, locale, open])

  const close = () => setOpen(false)

  return (
    <>
      <button
        aria-label={labels.title}
        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-gold-300 transition-colors hover:bg-green-800 hover:text-white"
        onClick={() => setOpen(true)}
        type="button"
      >
        <SearchIcon className="h-[22px] w-[22px]" />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50">
          <button
            aria-label={labels.close}
            className="absolute inset-0 bg-black/50"
            onClick={close}
            type="button"
          />
          <div
            aria-label={labels.title}
            aria-modal="true"
            className="relative mx-auto mt-24 w-[min(92vw,42rem)] rounded-card border border-green-800 bg-green-950 p-4 shadow-xl"
            role="dialog"
          >
            <div className="flex items-center gap-3">
              <input
                aria-label={labels.title}
                className="h-11 w-full rounded-card border border-green-800 bg-green-900 px-4 text-white placeholder:text-ink-300 focus:outline-none focus:ring-2 focus:ring-gold-500"
                onChange={(event) => setQuery(event.target.value)}
                placeholder={labels.placeholder}
                ref={inputRef}
                type="search"
                value={query}
              />
              <button
                className="inline-flex h-11 shrink-0 items-center justify-center rounded-card border border-green-800 px-4 text-sm text-white hover:bg-green-900"
                onClick={close}
                type="button"
              >
                {labels.close}
              </button>
            </div>

            <div className="mt-4 max-h-[60vh] overflow-y-auto">
              {loading ? <p className="px-2 py-3 text-sm text-ink-300">...</p> : null}
              {!loading && debouncedQuery.length >= SEARCH_MIN_QUERY_LENGTH && results.length === 0 ? (
                <p className="px-2 py-3 text-sm text-ink-300">{labels.noResults}</p>
              ) : null}
              <ul className="space-y-2">
                {results.map((result) => (
                  <li key={result.id}>
                    <a
                      className="block rounded-card border border-green-800 px-4 py-3 hover:bg-green-900"
                      href={`/${locale}/articles/${result.slug}`}
                      onClick={close}
                    >
                      <p className="font-headline text-base font-semibold text-white">{result.title}</p>
                      {result.excerpt ? (
                        <p className="mt-1 line-clamp-2 text-sm text-ink-300">{result.excerpt}</p>
                      ) : null}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

export default SearchDialog
