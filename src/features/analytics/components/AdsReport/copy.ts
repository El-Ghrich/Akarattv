import type { ReportRangeReason } from '../../lib/reportRange'

export type ReportLanguage = 'ar' | 'en' | 'fr'

export type ReportCopy = {
  adsCount: string
  adsView: string
  ad: string
  anonymous: string
  advertiser: string
  advertisersView: string
  allAdvertisers: string
  apply: string
  chartTitle: string
  clicks: string
  consented: string
  ctr: string
  endingSoon: string
  exportCsv: string
  from: string
  navLabel: string
  noData: string
  noViews: string
  period: string
  rangeErrors: Record<ReportRangeReason, string>
  selectAdvertiserToExport: string
  slot: string
  splitNote: string
  status: string
  subtitle: string
  title: string
  to: string
  topArticlesEmpty: string
  topArticlesSubtitle: string
  topArticlesTitle: string
  total: string
  trend: string
  unauthorized: string
  unavailable: string
  unavailableHint: string
  views: string
}

/**
 * Combined numbers stay prominent in the report; this label makes the two
 * measurement streams explicit without replacing the headline value.
 */
export function formatSplitCount(
  copy: ReportCopy,
  consented: string,
  anonymous: string,
): string {
  return `${consented} ${copy.consented} · ${anonymous} ${copy.anonymous}`
}

const copy: Record<ReportLanguage, ReportCopy> = {
  en: {
    ad: 'Ad',
    adsCount: 'Ads',
    adsView: 'By ad',
    anonymous: 'anonymous',
    advertiser: 'Advertiser',
    advertisersView: 'By advertiser',
    allAdvertisers: 'All advertisers',
    apply: 'Apply',
    chartTitle: 'Views and clicks over the selected period',
    clicks: 'Clicks',
    consented: 'consented',
    ctr: 'CTR',
    endingSoon: 'Ends soon',
    exportCsv: 'Export CSV',
    from: 'From',
    navLabel: 'Advertising report',
    noData: 'No ads match this range yet.',
    noViews: 'No views',
    period: 'Period',
    rangeErrors: {
      invalid: 'Use a valid YYYY-MM-DD date.',
      order: 'The start date must be on or before the end date.',
      'too-long': 'Reports cover at most 90 days at a time.',
    },
    selectAdvertiserToExport: 'Choose one advertiser to export a client CSV.',
    slot: 'Slot',
    splitNote:
      'Totals combine consented and anonymous measurements. Each number below shows the consented · anonymous split.',
    status: 'Status',
    subtitle: 'Views, clicks and CTR read from rolled-up analytics data.',
    title: 'Advertising report',
    to: 'To',
    topArticlesEmpty: 'No article views were recorded this week yet.',
    topArticlesSubtitle: 'Most-read articles across both editions in the last seven days.',
    topArticlesTitle: 'Top articles this week',
    total: 'Total',
    trend: 'Trend',
    unauthorized: 'Only administrators can open this report.',
    unavailable: 'Analytics is unavailable right now.',
    unavailableHint: 'Check the analytics database settings, then reload this page.',
    views: 'Views',
  },
  fr: {
    ad: 'Publicité',
    adsCount: 'Publicités',
    adsView: 'Par publicité',
    anonymous: 'anonymes',
    advertiser: 'Annonceur',
    advertisersView: 'Par annonceur',
    allAdvertisers: 'Tous les annonceurs',
    apply: 'Appliquer',
    chartTitle: 'Vues et clics sur la période sélectionnée',
    clicks: 'Clics',
    consented: 'avec consentement',
    ctr: 'Taux de clic',
    endingSoon: 'Se termine bientôt',
    exportCsv: 'Exporter en CSV',
    from: 'Du',
    navLabel: 'Rapport publicitaire',
    noData: 'Aucune publicité ne correspond à cette période.',
    noViews: 'Aucune vue',
    period: 'Période',
    rangeErrors: {
      invalid: 'Utilisez une date valide au format AAAA-MM-JJ.',
      order: 'La date de début doit précéder ou égaler la date de fin.',
      'too-long': 'Un rapport couvre au maximum 90 jours.',
    },
    selectAdvertiserToExport: 'Choisissez un annonceur pour exporter un CSV client.',
    slot: 'Emplacement',
    splitNote:
      'Les totaux combinent les mesures avec consentement et anonymes. Chaque nombre ci-dessous indique la répartition avec consentement · anonymes.',
    status: 'Statut',
    subtitle: 'Vues, clics et taux de clic issus des agrégats analytiques.',
    title: 'Rapport publicitaire',
    to: 'Au',
    topArticlesEmpty: 'Aucune vue d’article enregistrée cette semaine pour le moment.',
    topArticlesSubtitle: 'Articles les plus lus, toutes éditions confondues, sur sept jours.',
    topArticlesTitle: 'Articles les plus lus cette semaine',
    total: 'Total',
    trend: 'Tendance',
    unauthorized: 'Seuls les administrateurs peuvent ouvrir ce rapport.',
    unavailable: 'Les statistiques sont indisponibles pour le moment.',
    unavailableHint: 'Vérifiez la base analytique, puis rechargez cette page.',
    views: 'Vues',
  },
  ar: {
    ad: 'إعلان',
    adsCount: 'الإعلانات',
    adsView: 'حسب الإعلان',
    anonymous: 'مجهولة الهوية',
    advertiser: 'المعلن',
    advertisersView: 'حسب المعلن',
    allAdvertisers: 'كل المعلنين',
    apply: 'تطبيق',
    chartTitle: 'المشاهدات والنقرات خلال الفترة المحددة',
    clicks: 'النقرات',
    consented: 'بموافقة',
    ctr: 'نسبة النقر',
    endingSoon: 'ينتهي قريباً',
    exportCsv: 'تصدير CSV',
    from: 'من',
    navLabel: 'تقرير الإعلانات',
    noData: 'لا توجد إعلانات مطابقة لهذه الفترة.',
    noViews: 'لا مشاهدات',
    period: 'الفترة',
    rangeErrors: {
      invalid: 'استخدم تاريخاً صالحاً بصيغة YYYY-MM-DD.',
      order: 'يجب أن يكون تاريخ البداية قبل تاريخ النهاية أو مساوياً له.',
      'too-long': 'تغطي التقارير 90 يوماً كحد أقصى.',
    },
    selectAdvertiserToExport: 'اختر معلناً واحداً لتصدير ملف CSV للعميل.',
    slot: 'الموضع',
    splitNote:
      'تجمع الإجماليات بين القياسات بموافقة والمجهولة الهوية. يُظهر كل رقم أدناه التوزيع بموافقة · مجهولة الهوية.',
    status: 'الحالة',
    subtitle: 'المشاهدات والنقرات ونسبة النقر من البيانات المجمّعة.',
    title: 'تقرير الإعلانات',
    to: 'إلى',
    topArticlesEmpty: 'لم تُسجَّل أي مشاهدات للمقالات هذا الأسبوع بعد.',
    topArticlesSubtitle: 'المقالات الأكثر قراءة في النسختين خلال الأيام السبعة الماضية.',
    topArticlesTitle: 'المقالات الأكثر قراءة هذا الأسبوع',
    total: 'المجموع',
    trend: 'الاتجاه',
    unauthorized: 'يمكن لمديري النظام فقط فتح هذا التقرير.',
    unavailable: 'التحليلات غير متاحة الآن.',
    unavailableHint: 'تحقق من إعدادات قاعدة التحليلات ثم أعد تحميل الصفحة.',
    views: 'المشاهدات',
  },
}

export function reportLanguage(language: string | undefined): ReportLanguage {
  return language === 'ar' || language === 'fr' ? language : 'en'
}

export function reportCopy(language: string | undefined): ReportCopy {
  return copy[reportLanguage(language)]
}
