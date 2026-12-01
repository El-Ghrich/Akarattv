import { articleHref } from '@/features/articles/components/ArticleView/utils'
import type { Locale } from '@/i18n/routing'

import { mostReadContent } from '../../content/mostRead'
import type { MostReadItem } from '../../lib/mostRead'

type MostReadProps = {
  items: MostReadItem[]
  locale: Locale
  /** `rail` is the article sidebar, `section` is the full-width homepage block. */
  variant?: 'rail' | 'section'
}

const countFormatter = (locale: Locale) =>
  new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA')

/**
 * Public popularity widget. The server hides it by returning an empty list
 * until enough articles clear the view threshold, so this component can stay
 * a pure renderer.
 */
export function MostRead({ items, locale, variant = 'section' }: MostReadProps) {
  if (items.length === 0) return null

  const content = mostReadContent[locale]
  const format = countFormatter(locale)
  const id = `most-read-${variant}`
  const direction = locale === 'ar' ? 'rtl' : 'ltr'

  if (variant === 'rail') {
    return (
      <section
        aria-labelledby={id}
        className="rounded-card border border-line bg-surface p-5 shadow-xs"
        dir={direction}
      >
        <div className="mb-4 flex items-center gap-2 border-b border-line pb-3">
          <span className="h-2 w-2 rounded-full bg-gold-500" />
          <h2 className="m-0 font-headline text-body-ui font-bold text-green-900" id={id}>
            {content.title}
          </h2>
        </div>

        <ol className="m-0 list-none space-y-3 p-0">
          {items.map((item, index) => (
            <li key={item.id}>
              <a className="group flex items-start gap-3" href={articleHref(locale, item)}>
                <span className="mt-0.5 shrink-0 font-headline text-label font-bold text-gold-700">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block line-clamp-2 font-headline text-xs font-bold leading-snug text-ink-900 transition-colors group-hover:text-green-600">
                    {item.title}
                  </span>
                  <span className="mt-1 block text-[11px] text-ink-500">
                    {content.views(format.format(item.views))}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </section>
    )
  }

  return (
    <section aria-labelledby={id} className="pt-2" dir={direction}>
      <div className="mb-6 border-b border-line pb-3">
        <h2 className="m-0 font-headline text-h2 font-bold text-green-900" id={id}>
          {content.title}
        </h2>
        <div className="mt-1 h-[3px] w-12 rounded-full bg-gold-500" />
      </div>

      <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
        {items.map((item, index) => (
          <li
            className="group relative flex items-start gap-4 rounded-card border border-line bg-surface p-4 shadow-xs transition-all hover:border-gold-400"
            key={item.id}
          >
            <span
              aria-hidden="true"
              className="shrink-0 font-headline text-h3 font-bold leading-none text-gold-500"
            >
              {String(index + 1).padStart(2, '0')}
            </span>
            <div className="min-w-0">
              <h3 className="m-0 line-clamp-2 font-headline text-body-ui font-bold leading-snug text-ink-900 transition-colors group-hover:text-green-600">
                <a className="after:absolute after:inset-0" href={articleHref(locale, item)}>
                  {item.title}
                </a>
              </h3>
              <span className="mt-1 block text-meta text-ink-500">
                {content.views(format.format(item.views))}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
