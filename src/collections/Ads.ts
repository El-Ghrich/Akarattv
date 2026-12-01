import type { CollectionConfig, Validate } from 'payload'

import { isAdmin, isAdminOrEditor } from '@/access'
import { adSlots, type AdSlotKey } from '@/features/ads/content/adsRegistry'
import { requiredBreakpoints } from '@/features/ads/lib/adCreativeRequirements'
import {
  isAdSlotKey,
  validateCreativeAlt,
  validateCreativeFile,
  validateCreativeSize,
  type CreativeBreakpoint,
} from '@/features/ads/lib/adCreativeValidation'
import { validateAdDates, type AdDateValue } from '@/features/ads/lib/adDateValidation'
import { buildSlotOptions } from '@/features/ads/lib/adSlotOptions'
import { validateHttpsUrl } from '@/features/ads/lib/adUrlValidation'
import { revalidationTags } from '@/shared/lib/cacheTags'
import { l } from '@/shared/lib/labels'
import { revalidateContent } from '@/shared/lib/revalidate'

type RecordData = Record<string, unknown>

const asRecord = (value: unknown): RecordData =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordData) : {}

const relationID = (value: unknown): number | string | undefined => {
  if (value === null || value === undefined) return undefined
  if (typeof value === 'object') return asRecord(value).id as number | string | undefined

  return typeof value === 'number' || typeof value === 'string' ? value : undefined
}

/**
 * The creative is stored as a Media relation. Validation fetches the current
 * Media document so its localized alt text and pixel dimensions can be checked
 * against the selected slot.
 */
const creativeValidator =
  (breakpoint: CreativeBreakpoint): Validate =>
  async (value, options) => {
    const id = relationID(value)
    if (id === undefined) return true

    const data = { ...asRecord(options.data), ...asRecord(options.siblingData) }
    // The creative fields live in their own group, so the slot arrives from the
    // neighbouring identity group on `data`, not from `siblingData`.
    const slotKey = data.slot ?? asRecord(data.identity).slot
    if (!isAdSlotKey(slotKey)) return true

    const findByID = options.req?.payload?.findByID
    if (typeof findByID !== 'function') return true

    const media = asRecord(await findByID({ collection: 'media', id, locale: 'all' }))
    const slot = adSlots[slotKey as AdSlotKey]
    const altResult = validateCreativeAlt(media.alt)
    if (altResult !== true) return altResult

    const sizeResult = validateCreativeSize({
      breakpoint,
      height: media.height,
      slot,
      width: media.width,
    })
    if (sizeResult !== true) return sizeResult

    return validateCreativeFile({
      breakpoint,
      filesize: media.filesize,
      mimeType: media.mimeType,
      slot,
    })
  }

/**
 * Field-level validators only run when a relation is present. The slot field
 * carries the conditional requirement so an ad cannot be published with a
 * missing creative for a breakpoint the registry actually uses.
 */
const validateRequiredCreatives: Validate = (value, options) => {
  if (!isAdSlotKey(value)) return 'Choose a valid ad slot.'

  const data = { ...asRecord(options.data), ...asRecord(options.siblingData) }
  const creatives = asRecord(data.creatives)
  const slot = adSlots[value]
  const missing = requiredBreakpoints(slot).filter(
    (breakpoint) => relationID(creatives[`${breakpoint}Creative`]) === undefined,
  )

  if (missing.length === 0) return true

  return `${slot.label.en} needs a ${missing.join(' and ')} creative.`
}

const validateEndDate: Validate = (value, options) => {
  const data = { ...asRecord(options.data), ...asRecord(options.siblingData) }

  return validateAdDates({
    endDate: value as AdDateValue,
    startDate: data.startDate as AdDateValue,
  })
}

const validateWeight: Validate = (value) => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    return 'Weight must be a positive integer.'
  }

  return true
}

export const Ads: CollectionConfig = {
  slug: 'ads',
  labels: {
    singular: l('Ad', 'Publicité', 'إعلان'),
    plural: l('Ads', 'Publicités', 'إعلانات'),
  },
  admin: {
    useAsTitle: 'internalName',
    defaultColumns: [
      'internalName',
      'advertiser',
      'slot',
      'startDate',
      'endDate',
      'status',
      'analytics',
    ],
    group: l('Advertising', 'Publicité', 'الإعلانات'),
    components: {
      views: {
        list: {
          actions: ['@/features/ads/components/DuplicateAdAction#DuplicateAdAction'],
        },
      },
    },
  },
  access: {
    // Ad records contain internal notes and advertiser links. Public delivery
    // goes through the vetted DTO in /api/ads instead of Payload's REST API.
    read: isAdminOrEditor,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdmin,
  },
  hooks: {
    afterChange: [() => revalidateContent(revalidationTags.ad)],
    afterDelete: [() => revalidateContent(revalidationTags.ad)],
  },
  fields: [
    // Payload requires useAsTitle to be a top-level field.
    {
      name: 'internalName',
      type: 'text',
      required: true,
      label: l('Internal name', 'Nom interne', 'الاسم الداخلي'),
    },
    {
      type: 'group',
      name: 'identity',
      label: l('Identity', 'Identité', 'الهوية'),
      fields: [
        {
          name: 'advertiser',
          type: 'relationship',
          relationTo: 'advertisers',
          required: true,
          label: l('Advertiser', 'Annonceur', 'المعلن'),
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'draft',
          label: l('Status', 'Statut', 'الحالة'),
          options: [
            { label: l('Draft', 'Brouillon', 'مسودة'), value: 'draft' },
            { label: l('Active', 'Actif', 'نشط'), value: 'active' },
            { label: l('Paused', 'En pause', 'متوقف'), value: 'paused' },
          ],
        },
        {
          name: 'slot',
          type: 'select',
          required: true,
          label: l('Slot', 'Emplacement', 'الموضع'),
          options: buildSlotOptions(adSlots),
          validate: validateRequiredCreatives,
          admin: {
            components: {
              Description: '@/features/ads/components/AdSlotHelp#AdSlotHelp',
            },
          },
        },
      ],
    },
    {
      type: 'group',
      name: 'creatives',
      label: l('Creatives', 'Créatives', 'المواد الإعلانية'),
      admin: {
        components: {
          Description: '@/features/ads/components/AdCreativeChecklist#AdCreativeChecklist',
        },
      },
      fields: [
        {
          name: 'desktopCreative',
          type: 'upload',
          relationTo: 'media',
          required: false,
          label: l('Desktop creative', 'Créative desktop', 'المادة الإعلانية لسطح المكتب'),
          validate: creativeValidator('desktop'),
          admin: {
            components: {
              Description: '@/features/ads/components/AdCreativeDescription#DesktopCreativeDescription',
            },
          },
        },
        {
          name: 'mobileCreative',
          type: 'upload',
          relationTo: 'media',
          required: false,
          label: l('Mobile creative', 'Créative mobile', 'المادة الإعلانية للجوال'),
          validate: creativeValidator('mobile'),
          admin: {
            components: {
              Description: '@/features/ads/components/AdCreativeDescription#MobileCreativeDescription',
            },
          },
        },
      ],
    },
    {
      type: 'group',
      name: 'delivery',
      label: l('Delivery', 'Diffusion', 'العرض'),
      fields: [
        {
          name: 'destinationUrl',
          type: 'text',
          required: true,
          label: l('Destination URL', 'URL de destination', 'رابط الوجهة'),
          validate: validateHttpsUrl,
          admin: {
            description: l(
              'Must start with https://.',
              'Doit commencer par https://.',
              'يجب أن يبدأ بـ https://.',
            ),
          },
        },
        {
          name: 'labelText',
          type: 'text',
          localized: true,
          defaultValue: ({ locale }: { locale?: string }) =>
            locale === 'fr' ? 'Publicité' : 'إعلان',
          label: l('Ad label', 'Libellé publicitaire', 'وسم الإعلان'),
        },
        {
          name: 'startDate',
          type: 'date',
          required: true,
          label: l('Start date', 'Date de début', 'تاريخ البدء'),
        },
        {
          name: 'endDate',
          type: 'date',
          required: true,
          label: l('End date', 'Date de fin', 'تاريخ الانتهاء'),
          validate: validateEndDate,
        },
        {
          name: 'weight',
          type: 'number',
          required: true,
          defaultValue: 1,
          label: l('Weight', 'Poids', 'الوزن'),
          validate: validateWeight,
          admin: {
            description: l(
              'Relative chance of being selected among ads in the same slot.',
              'Chance relative d’être choisie parmi les publicités du même emplacement.',
              'الاحتمال النسبي للاختيار بين الإعلانات في نفس الموضع.',
            ),
          },
        },
      ],
    },
    {
      type: 'ui',
      name: 'analytics',
      label: l('Views and clicks', 'Vues et clics', 'المشاهدات والنقرات'),
      admin: {
        components: {
          Cell: '@/features/analytics/components/AdMetricsCell#AdMetricsCell',
        },
        width: '14rem',
      },
    },
    {
      type: 'group',
      name: 'targeting',
      label: l('Targeting (v2)', 'Ciblage (v2)', 'الاستهداف (الإصدار ٢)'),
      admin: {
        description: l(
          'Reserved for future filtering. Not used by delivery yet.',
          'Réservé aux filtres futurs. Pas encore utilisé par la diffusion.',
          'مخصص للتصفية المستقبلية. غير مستخدم في العرض حالياً.',
        ),
      },
      fields: [
        {
          name: 'locale',
          type: 'select',
          options: [
            { label: 'العربية', value: 'ar' },
            { label: 'Français', value: 'fr' },
          ],
          label: l('Locale', 'Langue', 'اللغة'),
        },
        {
          name: 'categories',
          type: 'relationship',
          relationTo: 'categories',
          hasMany: true,
          label: l('Categories', 'Catégories', 'التصنيفات'),
        },
        {
          name: 'regions',
          type: 'relationship',
          relationTo: 'regions',
          hasMany: true,
          label: l('Regions', 'Régions', 'المناطق'),
        },
      ],
    },
  ],
}
