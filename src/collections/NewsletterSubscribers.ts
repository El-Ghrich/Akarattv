import type { CollectionConfig } from 'payload'

import { isAdmin, isAdminOrEditor } from '@/access'
import { l } from '@/shared/lib/labels'

export const NewsletterSubscribers: CollectionConfig = {
  slug: 'newsletter-subscribers',
  labels: {
    singular: l('Newsletter subscriber', 'Abonné newsletter', 'مشترك النشرة البريدية'),
    plural: l('Newsletter subscribers', 'Abonnés newsletter', 'مشتركو النشرة البريدية'),
  },
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'locale', 'source', 'status', 'subscribedAt'],
    group: l('Content', 'Contenu', 'المحتوى'),
  },
  access: {
    read: isAdminOrEditor,
    create: isAdmin,
    update: isAdminOrEditor,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'email',
      type: 'email',
      required: true,
      unique: true,
      index: true,
    },
    {
      name: 'locale',
      type: 'select',
      required: true,
      defaultValue: 'ar',
      options: [
        { label: l('Arabic', 'Arabe', 'العربية'), value: 'ar' },
        { label: l('French', 'Français', 'الفرنسية'), value: 'fr' },
      ],
    },
    {
      name: 'source',
      type: 'text',
      defaultValue: 'website',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'subscribed',
      options: [
        { label: l('Subscribed', 'Abonné', 'مشترك'), value: 'subscribed' },
        { label: l('Unsubscribed', 'Désabonné', 'ألغى الاشتراك'), value: 'unsubscribed' },
      ],
    },
    {
      name: 'subscribedAt',
      type: 'date',
    },
  ],
  timestamps: true,
}
