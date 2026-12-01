import type { I18nClient } from '@payloadcms/translations'
import type { Payload, TypedUser } from 'payload'

import { checkRole } from '@/access'
import type { User } from '@/payload-types'

import { loadWeeklyTopArticles, type WeeklyTopArticle } from '../../server/mostRead'
import { reportCopy, reportLanguage } from '../AdsReport/copy'

type TopArticlesPanelProps = {
  i18n: I18nClient
  payload: Payload
  user?: TypedUser
}

/**
 * Dashboard panel for editors and admins. It shows the week's most-read
 * articles across both editions and links straight to the article editor.
 * Analytics or article-query failures leave an empty panel instead of breaking
 * the dashboard.
 */
export async function TopArticlesPanel({ i18n, payload, user }: TopArticlesPanelProps) {
  const isStaff =
    checkRole('admin', user as User | null | undefined) ||
    checkRole('editor', user as User | null | undefined)

  if (!isStaff) return null

  const language = reportLanguage(i18n.language)
  const copy = reportCopy(language)
  const number = new Intl.NumberFormat(language)
  let items: WeeklyTopArticle[] = []

  try {
    items = await loadWeeklyTopArticles(
      payload,
      language === 'fr' ? 'fr' : 'ar',
    )
  } catch (error) {
    console.error('[analytics/top-articles] panel load failed', error)
  }

  return (
    <section className="akarat-report__panel akarat-top-articles">
      <div className="akarat-report__panel-heading">
        <div>
          <h2>{copy.topArticlesTitle}</h2>
          <p className="akarat-top-articles__subtitle">{copy.topArticlesSubtitle}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="akarat-report__notice">{copy.topArticlesEmpty}</p>
      ) : (
        <ol className="akarat-top-articles__list">
          {items.map((item, index) => (
            <li key={item.id}>
              <span className="akarat-top-articles__rank">{index + 1}</span>
              <a
                className="akarat-top-articles__link"
                href={`${payload.config.routes.admin}/collections/articles/${item.id}`}
              >
                {item.title}
              </a>
              <span className="akarat-top-articles__views">
                {number.format(item.views)} {copy.views}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
