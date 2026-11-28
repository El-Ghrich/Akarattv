import type { CollectionConfig } from 'payload'

import { isAdmin, isAdminOrEditor } from '@/access'
import { revalidationTags } from '@/shared/lib/cacheTags'
import { l } from '@/shared/lib/labels'
import { revalidateContent } from '@/shared/lib/revalidate'

export const Advertisers: CollectionConfig = {
  slug: 'advertisers',
  labels: {
    singular: l('Advertiser', 'Annonceur', 'المعلن'),
    plural: l('Advertisers', 'Annonceurs', 'المعلنون'),
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'contact', 'logo', 'updatedAt'],
    group: l('Advertising', 'Publicité', 'الإعلانات'),
  },
  access: {
    // Contact details and notes are private. Delivery uses a separate public DTO.
    read: isAdminOrEditor,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdmin,
  },
  // Advertiser names and logos are projected into ad delivery.
  hooks: {
    afterChange: [() => revalidateContent(revalidationTags.ad)],
    afterDelete: [() => revalidateContent(revalidationTags.ad)],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      label: l('Name', 'Nom', 'الاسم'),
    },
    {
      name: 'contact',
      type: 'text',
      label: l('Contact', 'Contact', 'جهة الاتصال'),
      admin: {
        description: l(
          'Email, phone or both.',
          'E-mail, téléphone ou les deux.',
          'بريد إلكتروني أو هاتف أو كلاهما.',
        ),
      },
    },
    {
      name: 'logo',
      type: 'upload',
      relationTo: 'media',
      label: l('Logo', 'Logo', 'الشعار'),
    },
    {
      name: 'notes',
      type: 'textarea',
      label: l('Notes', 'Notes', 'ملاحظات'),
    },
  ],
}
