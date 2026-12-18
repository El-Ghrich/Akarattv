'use client'

import { useState, type FormEvent } from 'react'

import { MailCheckIcon, ShieldCheckIcon } from '@/shared/ui/icons'
import type { Locale } from '@/i18n/routing'

export type NewsletterSignupProps = {
  id: string
  titleId: string
  locale: Locale
  source: string
  title: string
  description: string
  emailLabel: string
  placeholder: string
  button: string
  privacy?: string
  successTitle: string
  successDescription: string
  errorMessage: string
}

type Status = 'idle' | 'loading' | 'success' | 'error'

export function NewsletterSignup({
  id,
  titleId,
  locale,
  source,
  title,
  description,
  emailLabel,
  placeholder,
  button,
  privacy,
  successTitle,
  successDescription,
  errorMessage,
}: NewsletterSignupProps) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'loading') return
    setStatus('loading')

    try {
      const response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, locale, source }),
      })
      if (!response.ok) throw new Error('subscribe failed')
      setStatus('success')
      setEmail('')
    } catch {
      setStatus('error')
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="relative overflow-hidden rounded-card border border-gold-500/20 bg-green-900 p-8 text-white shadow-md sm:p-12"
      id={id}
    >
      <div aria-hidden="true" className="newsletter-backdrop pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-green-950/55 via-green-900/45 to-green-900/35"
      />

      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-gold-500/40 bg-green-800 text-gold-400">
          <MailCheckIcon className="h-6 w-6" />
        </div>

        <h2 className="m-0 mb-2 font-headline text-h1 font-extrabold text-white" id={titleId}>
          {title}
        </h2>

        <p className="m-0 mb-8 max-w-xl text-body-article leading-relaxed text-gold-300">
          {description}
        </p>

        {status === 'success' ? (
          <div className="newsletter-success w-full max-w-xl rounded-card border border-gold-500/30 bg-green-800/60 px-6 py-8" role="status" aria-live="polite">
            <div className="newsletter-success__icon mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gold-500 text-green-950">
              <svg aria-hidden="true" className="h-8 w-8" fill="none" viewBox="0 0 24 24">
                <path
                  className="newsletter-success__check"
                  d="M5 13l4 4L19 7"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                />
              </svg>
            </div>
            <p className="m-0 font-headline text-h3 font-bold text-white">{successTitle}</p>
            <p className="m-0 mt-2 text-body-ui text-gold-300">{successDescription}</p>
          </div>
        ) : (
          <form className="w-full max-w-xl" onSubmit={onSubmit}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <input
                  aria-label={emailLabel}
                  className="h-12 w-full rounded-card border border-line bg-surface px-4 text-body-ui text-ink-900 placeholder:text-ink-500 focus:outline-none focus:ring-2 focus:ring-gold-500"
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={placeholder}
                  required
                  type="email"
                  value={email}
                />
              </div>
              <button
                className="h-12 whitespace-nowrap rounded-card bg-gold-500 px-8 font-headline text-body-ui font-bold text-green-950 shadow-sm transition-colors hover:bg-gold-400 focus:outline-none focus:ring-2 focus:ring-gold-500 focus:ring-offset-2 focus:ring-offset-green-900 disabled:opacity-70"
                disabled={status === 'loading'}
                type="submit"
              >
                {status === 'loading' ? '...' : button}
              </button>
            </div>
            {status === 'error' ? (
              <p className="m-0 mt-3 text-sm text-red-300" role="alert">
                {errorMessage}
              </p>
            ) : null}
          </form>
        )}

        {privacy ? (
          <p className="m-0 mt-4 flex items-center gap-2 text-meta text-ink-300">
            <ShieldCheckIcon className="h-[15px] w-[15px] text-gold-400" />
            <span>{privacy}</span>
          </p>
        ) : null}
      </div>
    </section>
  )
}

export default NewsletterSignup
