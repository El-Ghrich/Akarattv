import { describe, expect, it } from 'vitest'

import { Advertisers } from '@/collections/Advertisers'

type Field = {
  name?: string
  relationTo?: string
  required?: boolean
  type?: string
}

type AccessFn = (args: { req: { user?: { roles?: unknown } } }) => boolean

const fields = Advertisers.fields as Field[]
const field = (name: string) => fields.find((candidate) => candidate.name === name)

const can = (access: unknown, role: 'admin' | 'editor' | undefined) =>
  (access as AccessFn)({ req: { user: role ? { roles: role } : undefined } })

describe('Advertisers collection', () => {
  it('is registered with the expected identity', () => {
    expect(Advertisers.slug).toBe('advertisers')
    expect(Advertisers.labels?.singular).toMatchObject({ en: 'Advertiser', fr: 'Annonceur' })
    expect(Advertisers.admin?.useAsTitle).toBe('name')
    expect(Advertisers.admin?.group).toMatchObject({ en: 'Advertising' })
  })

  it('requires a name', () => {
    const name = field('name')

    expect(name?.type).toBe('text')
    expect(name?.required).toBe(true)
  })

  it('stores contact details as text', () => {
    expect(field('contact')?.type).toBe('text')
  })

  it('links an optional logo to Media', () => {
    const logo = field('logo')

    expect(logo?.type).toBe('upload')
    expect(logo?.relationTo).toBe('media')
    expect(logo?.required).not.toBe(true)
  })

  it('stores free-form notes in a textarea', () => {
    const notes = field('notes')

    expect(notes?.type).toBe('textarea')
    expect(notes?.required).not.toBe(true)
  })

  it('lets admins and editors create and update, but only admins delete', () => {
    expect(can(Advertisers.access?.create, 'editor')).toBe(true)
    expect(can(Advertisers.access?.create, 'admin')).toBe(true)
    expect(can(Advertisers.access?.create, undefined)).toBe(false)

    expect(can(Advertisers.access?.update, 'editor')).toBe(true)
    expect(can(Advertisers.access?.delete, 'editor')).toBe(false)
    expect(can(Advertisers.access?.delete, 'admin')).toBe(true)
  })

  it('keeps advertiser contact details and notes out of anonymous reads', () => {
    expect(can(Advertisers.access?.read, 'admin')).toBe(true)
    expect(can(Advertisers.access?.read, 'editor')).toBe(true)
    expect(can(Advertisers.access?.read, undefined)).toBe(false)
  })
})
