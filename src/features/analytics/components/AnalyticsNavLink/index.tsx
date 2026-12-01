'use client'

import { Link, NavGroup, useAuth, useConfig, useTranslation } from '@payloadcms/ui'

import { checkRole } from '@/access'
import type { User } from '@/payload-types'

import { reportCopy, reportLanguage } from '../AdsReport/copy'

/**
 * Custom admin views are not added to the automatic nav, so the report gets an
 * explicit link. Only admins see it, matching the report's own access check.
 */
export function AnalyticsNavLink() {
  const { i18n } = useTranslation()
  const { config } = useConfig()
  const { user } = useAuth()

  if (!checkRole('admin', (user as User | null) ?? null)) return null

  const copy = reportCopy(reportLanguage(i18n.language))
  const href = `${config.routes.admin}/ads-report`

  return (
    <NavGroup label="">
      <Link className="nav__link" href={href} prefetch={false}>
        <span className="nav__link-label">{copy.navLabel}</span>
      </Link>
    </NavGroup>
  )
}
