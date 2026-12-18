import Image from 'next/image'
import React from 'react'

import { LocaleSwitcher } from '@/features/navigation/components/LocaleSwitcher'
import { CalendarIcon, GlobeIcon, MenuIcon } from '@/shared/ui/icons'
import { SiteNav } from '@/features/navigation/components/SiteHeader/SiteNav'
import { SearchDialog } from '@/features/search/components/SearchDialog'
import { homeContent } from '@/features/home/content'
import type { LocaleAlternate } from '@/i18n/alternates'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { getCategoryNav } from '@/features/navigation/lib/nav'

export type SiteHeaderProps = {
  alternates: LocaleAlternate[]
  locale: Locale
  newsletterHref?: string
}

const formatDate = (locale: Locale): string =>
  new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-MA', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Africa/Casablanca',
    weekday: 'long',
    year: 'numeric',
  }).format(new Date())

const logo = '/akarattv-white.png'

/**
 * Rendered by the locale layout. The layout resolves the page alternates from
 * `x-pathname`, so the switcher can point at the translated slug even though a
 * layout does not receive the child route params.
 */
export async function SiteHeader({
  alternates,
  locale,
  newsletterHref,
}: SiteHeaderProps) {
  const content = homeContent[locale].header
  const date = formatDate(locale)
  const newsletterTarget = newsletterHref ?? `/${locale}#newsletter-section`
  const navItems = await getCategoryNav(locale)

  return (
    <>
      <aside className="border-b border-green-900 bg-green-950 text-meta text-ink-300">
        <div className="mx-auto flex h-9 max-w-content items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex items-center gap-2 whitespace-nowrap">
              <CalendarIcon className="h-[17px] w-[17px] text-gold-400" />
              <time className="truncate" dateTime={new Date().toISOString()}>
                {date}
              </time>
            </div>
            

            {/* <span aria-hidden="true" className="hidden text-green-800 sm:inline">
              |
            </span> */}

            {/* <div className="hidden items-center gap-2 whitespace-nowrap sm:flex">
              <TrendUpIcon className="h-[17px] w-[17px] text-gold-400" />
              <span className="font-semibold text-white">{content.marketLabel}</span>
              <span className="font-bold tabular-nums text-success">{content.marketIndex}</span>
            </div> */}
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <div className="flex items-center gap-1.5">
              <GlobeIcon className="h-[17px] w-[17px] text-gold-400" />
              <LocaleSwitcher
                alternates={alternates}
                locale={locale}
                separatorClassName="text-green-700"
              />
            </div>

            
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-40 bg-green-900 shadow-md">
        <div className="mx-auto flex h-20 max-w-content items-center gap-3 px-4 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-6">
            <Link
              aria-label={content.homeLabel}
              className="group inline-flex shrink-0 items-center py-1"
              href="/"
              locale={locale}
            >
              
                <Image
                  alt={content.siteName}
                  className="h-9 w-auto sm:h-11"
                  // Above the fold, but far too small to deserve a preload.
                  height={391}
                  loading="eager"
                  src={logo}
                  width={742}
                />
            </Link>

            <SiteNav items={navItems} label={content.siteName} locale={locale} />
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <SearchDialog
              labels={{
                close: locale === 'ar' ? 'إغلاق' : 'Fermer',
                noResults: locale === 'ar' ? 'لا توجد نتائج' : 'Aucun résultat',
                placeholder: locale === 'ar' ? 'ابحث عن مقال...' : 'Rechercher un article...',
                title: content.search,
              }}
              locale={locale}
            />

            <a
              className="hidden h-10 items-center justify-center rounded-card bg-gold-500 px-4 font-headline text-[13px] font-bold text-green-950 shadow-sm transition-colors hover:bg-gold-400 focus:outline-none focus:ring-2 focus:ring-gold-500 focus:ring-offset-2 sm:inline-flex"
              href={newsletterTarget}
            >
              {content.newsletter}
            </a>

            <details className="group relative lg:hidden">
              <summary
                aria-label={content.menu}
                className="inline-flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-gold-300 transition-colors hover:bg-green-800 hover:text-white [&::-webkit-details-marker]:hidden"
              >
                <MenuIcon className="h-6 w-6" />
              </summary>

              <div className="absolute end-0 top-full z-50 mt-2 w-72 rounded-card border border-green-800 bg-green-900 p-3 shadow-xl">
                <SiteNav
                  items={navItems}
                  label={content.siteName}
                  locale={locale}
                  variant="mobile"
                />

                <a
                  className="mt-2 flex h-11 items-center justify-center rounded-card bg-gold-500 px-5 font-headline text-body-ui font-bold text-green-950 transition-colors hover:bg-gold-400"
                  href={newsletterTarget}
                >
                  {content.newsletter}
                </a>
              </div>
            </details>
          </div>
        </div>
      </header>
    </>
  )
}

export default SiteHeader
