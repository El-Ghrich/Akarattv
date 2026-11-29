import { describe, expect, it } from 'vitest'

import { adminErrorHook } from '@/shared/lib/adminErrorHook'

type HookArgs = {
  collection?: Record<string, unknown>
  context: Record<string, unknown>
  error: Error
  req: Record<string, unknown>
  result?: { errors?: Array<Record<string, unknown>> }
}

const args = (overrides: Partial<HookArgs> = {}): HookArgs => ({
  collection: { labels: { singular: 'Article' }, slug: 'articles' },
  context: {},
  error: new Error('database connection refused'),
  req: { user: { roles: 'editor' } },
  result: { errors: [{ message: 'Something went wrong.' }] },
  ...overrides,
})

describe('admin error hook', () => {
  it('shows the real failure to authenticated editors instead of a generic message', () => {
    expect(adminErrorHook(args() as never)).toEqual({
      response: {
        errors: [{ message: 'Article: database connection refused', name: 'Error' }],
      },
    })
  })

  it('does not leak error details to anonymous requests', () => {
    expect(adminErrorHook(args({ req: { user: null } }) as never)).toBeUndefined()
  })

  it('does not duplicate field errors Payload already formatted', () => {
    const result = {
      errors: [
        {
          data: { errors: [{ message: 'Title is required.', path: 'title' }] },
          message: 'The following fields are invalid: title',
        },
      ],
    }

    expect(
      adminErrorHook(args({ error: Object.assign(new Error('invalid'), { name: 'ValidationError' }), result }) as never),
    ).toBeUndefined()
  })
})
