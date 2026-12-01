import { describe, expect, it } from 'vitest'

import { privacy as privacyAr } from '@/features/info/content/ar/privacy'
import { privacy as privacyFr } from '@/features/info/content/fr/privacy'

const analyticsText = (privacy: typeof privacyFr): string => {
  const section = privacy.sections.find((entry) => entry.id === 'analytics')

  return [
    section?.paragraphs.join(' ') ?? '',
    (section?.bullets ?? []).join(' '),
    section?.note ?? '',
    privacy.sections
      .filter((entry) => ['retention', 'processors', 'rights'].includes(entry.id))
      .map((entry) => [...entry.paragraphs, ...(entry.bullets ?? []), entry.note ?? ''].join(' '))
      .join(' '),
  ].join(' ')
}

describe('privacy copy for dual analytics streams', () => {
  it('explains both French streams, GPC and consented-only uniques', () => {
    const text = analyticsText(privacyFr)

    for (const phrase of [
      'Deux flux de mesure distincts',
      'flux avec consentement',
      'flux anonyme',
      'adresse IP',
      'agent utilisateur',
      'chemin de page',
      'Global Privacy Control',
      'visiteurs uniques',
    ]) {
      expect(text).toContain(phrase)
    }
  })

  it('explains both Arabic streams, GPC and consented-only uniques', () => {
    const text = analyticsText(privacyAr)

    for (const phrase of [
      'تدفقَي قياس منفصلين',
      'التدفق المرتبط بالموافقة',
      'التدفق المجهول',
      'عنوان IP',
      'مسار الصفحة',
      'Global Privacy Control',
      'الزوار الفريدين',
    ]) {
      expect(text).toContain(phrase)
    }
  })
})
