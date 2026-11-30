import type { Locale } from '@/i18n/routing'

export type ConsentContent = {
  banner: {
    accept: string
    description: string
    privacyLabel: string
    reject: string
    settings: string
    title: string
  }
  footerSettings: string
  preferences: {
    accept: string
    analyticsDescription: string
    analyticsTitle: string
    close: string
    essentialDescription: string
    essentialTitle: string
    reject: string
    save: string
    statusDenied: string
    statusGranted: string
    title: string
  }
}

export const consentContent: Record<Locale, ConsentContent> = {
  ar: {
    banner: {
      accept: 'قبول الكوكيز',
      description:
        'نستخدم التحليلات لقياس الزيارات، بما في ذلك قياس أولي على الموقع وGoogle Analytics. تُفعّل بعد موافقتك، وإذا رفضت تُرسل Google إحصاءات دون كوكيز فقط.',
      privacyLabel: 'سياسة الخصوصية',
      reject: 'رفض الكوكيز',
      settings: 'الإعدادات',
      title: 'ملفات تعريف الارتباط',
    },
    footerSettings: 'إعدادات ملفات تعريف الارتباط',
    preferences: {
      accept: 'قبول الكوكيز',
      analyticsDescription:
        'تساعدنا على معرفة الصفحات الأكثر قراءة ومصدر الزيارات، عبر Google Analytics وقياس أولي لمشاهدات الإعلانات وقراءات المقالات. لا تُحفظ الكوكيز قبل موافقتك، ولا يُرسل القياس الأولي عند الرفض. إذا رفضت تُرسل Google إشارات قياس دون معرّفات تتبع، ويمكن سحب الموافقة في أي وقت.',
      analyticsTitle: 'التحليلات (Google Analytics 4 والقياس الأولي)',
      close: 'إغلاق',
      essentialDescription:
        'مطلوبة لتشغيل الموقع، حفظ اللغة، وأمان الجلسة. تعمل دائماً ولا يمكن تعطيلها.',
      essentialTitle: 'ملفات ضرورية',
      reject: 'رفض الكوكيز',
      save: 'حفظ التفضيلات',
      statusDenied: 'غير مفعّلة',
      statusGranted: 'مفعّلة',
      title: 'إعدادات ملفات تعريف الارتباط',
    },
  },
  fr: {
    banner: {
      accept: 'Accepter les témoins',
      description:
        'Nous mesurons l’audience avec Google Analytics et un suivi interne. Le suivi interne ne démarre qu’après votre accord ; en cas de refus, seules des mesures sans témoins sont envoyées à Google.',
      privacyLabel: 'Politique de confidentialité',
      reject: 'Refuser les témoins',
      settings: 'Paramètres',
      title: 'Témoins de navigation',
    },
    footerSettings: 'Paramètres des témoins',
    preferences: {
      accept: 'Accepter les témoins',
      analyticsDescription:
        'Ils nous aident à savoir quelles pages sont les plus lues et d’où viennent les visites, via Google Analytics et un suivi interne des vues d’annonces et des lectures d’articles. Aucun témoin n’est déposé avant votre accord et le suivi interne reste désactivé en cas de refus. Google reçoit alors des mesures sans identifiant de suivi. Retirables à tout moment.',
      analyticsTitle: 'Analyse d’audience (Google Analytics 4 et suivi interne)',
      close: 'Fermer',
      essentialDescription:
        'Nécessaires au fonctionnement du site, à la gestion de la langue et à la sécurité de la session. Ils sont toujours actifs et ne peuvent pas être désactivés.',
      essentialTitle: 'Témoins essentiels',
      reject: 'Refuser les témoins',
      save: 'Enregistrer les préférences',
      statusDenied: 'Désactivés',
      statusGranted: 'Activés',
      title: 'Paramètres des témoins',
    },
  },
}
