import { NewsletterSignup } from '@/features/newsletter/components/NewsletterSignup'
import type { ArticleContent } from '@/features/articles/content/article'
import type { Locale } from '@/i18n/routing'

export function ArticleNewsletter({ content, locale }: { content: ArticleContent; locale: Locale }) {
  return (
    <NewsletterSignup
      button={content.newsletter.button}
      description={content.newsletter.description}
      emailLabel={content.newsletter.emailLabel}
      errorMessage={locale === 'ar' ? 'تعذر الاشتراك. حاول مرة أخرى.' : "Impossible de s'abonner. Réessayez."}
      id="newsletter-block"
      locale={locale}
      placeholder={content.newsletter.placeholder}
      source="article_newsletter"
      successDescription={
        locale === 'ar'
          ? 'شكراً لك. سنرسل لك آخر أخبار العقار والتحليلات.'
          : 'Merci. Vous recevrez nos dernières actualités et analyses immobilières.'
      }
      successTitle={locale === 'ar' ? 'تم الاشتراك بنجاح' : 'Inscription confirmée'}
      title={content.newsletter.title}
      titleId="article-newsletter-title"
    />
  )
}
