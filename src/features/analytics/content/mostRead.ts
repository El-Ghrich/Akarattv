import type { Locale } from '@/i18n/routing'

export type MostReadContent = {
  title: string
  /** Receives an already localised number, e.g. "1 234". */
  views: (formattedCount: string) => string
}

const ar: MostReadContent = {
  title: 'الأكثر قراءة',
  views: (count) => `${count} مشاهدة`,
}

const fr: MostReadContent = {
  title: 'Les plus lus',
  views: (count) => `${count} vues`,
}

export const mostReadContent: Record<Locale, MostReadContent> = { ar, fr }
