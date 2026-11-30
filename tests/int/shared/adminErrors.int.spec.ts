import { describe, expect, it } from 'vitest'

import {
  adminFieldErrors,
  adminValidationBody,
  formatAdminError,
  readAdminError,
} from '@/shared/lib/adminErrors'

const validationError = {
  data: {
    errors: [
      { message: 'End date must be after start date.', path: 'delivery.endDate' },
      { message: 'Choose a valid ad slot.', path: 'identity.slot' },
    ],
  },
  name: 'ValidationError',
}

describe('admin error formatting', () => {
  it('extracts every Payload field error and ignores empty values', () => {
    expect(
      adminFieldErrors({
        ...validationError,
        data: {
          errors: [
            ...validationError.data.errors,
            { message: '', path: 'empty' },
            { message: 'Duplicate.', path: 'delivery.endDate' },
          ],
        },
      }),
    ).toEqual([
      { field: 'delivery.endDate', message: 'End date must be after start date.' },
      { field: 'identity.slot', message: 'Choose a valid ad slot.' },
    ])
  })

  it('builds a body Payload admin attaches to the exact fields', () => {
    expect(adminValidationBody({ details: adminFieldErrors(validationError), fallbackMessage: 'Invalid ad data.' })).toEqual({
      details: validationError.data.errors.map(({ message, path }) => ({ field: path, message })),
      error:
        'Invalid ad data: delivery.endDate: End date must be after start date.; identity.slot: Choose a valid ad slot.',
      errors: [
        {
          data: {
            errors: validationError.data.errors.map(({ message, path }) => ({
              message: `${path}: ${message}`,
              path,
            })),
          },
          message:
            'Invalid ad data: delivery.endDate: End date must be after start date.; identity.slot: Choose a valid ad slot.',
        },
      ],
    })
  })

  it('formats Payload REST field errors for an admin toast', () => {
    expect(
      formatAdminError(
        {
          errors: [
            {
              data: { errors: [{ message: 'Title is required.', path: 'title' }] },
              message: 'The following fields are invalid: title',
              name: 'ValidationError',
            },
          ],
        },
        'Unable to save.',
        { status: 400, statusText: 'Bad Request' },
      ),
    ).toBe('title: Title is required.')
  })

  it('formats our detailed API errors for an admin toast', () => {
    expect(
      formatAdminError(
        {
          details: [{ field: 'creatives.mobileCreative', message: 'Use a 3.20:1 image.' }],
          error: 'Invalid ad data: creatives.mobileCreative: Use a 3.20:1 image.',
          errors: [],
        },
        'Unable to save.',
      ),
    ).toBe('creatives.mobileCreative: Use a 3.20:1 image.')
  })

  it('keeps a flat API message and falls back to the status when there is no body', () => {
    expect(formatAdminError({ error: 'Unauthorized.' }, 'Unable to save.')).toBe('Unauthorized.')
    expect(
      formatAdminError(undefined, 'Unable to save.', { status: 400, statusText: 'Bad Request' }),
    ).toBe('Unable to save. (400 Bad Request)')
  })

  it('reads the message from a failed JSON response', async () => {
    const response = new Response(
      JSON.stringify({ errors: [{ message: 'Too many login attempts.' }] }),
      { status: 429, statusText: 'Too Many Requests' },
    )

    await expect(readAdminError(response, 'Unable to save.')).resolves.toBe(
      'Too many login attempts.',
    )
  })
})
