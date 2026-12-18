import { NewsletterSignup } from '@/features/newsletter/components/NewsletterSignup'
import type { HomeContent } from '@/features/home/content'
import type { Locale } from '@/i18n/routing'

export const NewsletterBand = ({ content, locale }: { content: HomeContent; locale: Locale }) => (
  <NewsletterSignup
    button={content.newsletter.button}
    description={content.newsletter.description}
    emailLabel={content.newsletter.emailLabel}
    errorMessage={locale === 'ar' ? 'تعذر الاشتراك. حاول مرة أخرى.' : "Impossible de s'abonner. Réessayez."}
    id="newsletter-section"
    locale={locale}
    placeholder={content.newsletter.placeholder}
    privacy={content.newsletter.privacy}
    source="home_newsletter"
    successDescription={
      locale === 'ar'
        ? 'شكراً لك. سنرسل لك آخر أخبار العقار والتحليلات.'
        : 'Merci. Vous recevrez nos dernières actualités et analyses immobilières.'
    }
    successTitle={locale === 'ar' ? 'تم الاشتراك بنجاح' : 'Inscription confirmée'}
    title={content.newsletter.title}
    titleId="newsletter-title"
  />
)
