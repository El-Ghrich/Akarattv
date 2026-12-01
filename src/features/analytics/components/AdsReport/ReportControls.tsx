'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import type { ReportCopy } from './copy'

type ReportControlsProps = {
  advertiser: string
  advertisers: Array<{ id: string; name: string }>
  copy: ReportCopy
  from: string
  to: string
  view: 'ads' | 'advertisers'
}

export function ReportControls({
  advertiser,
  advertisers,
  copy,
  from,
  to,
  view,
}: ReportControlsProps) {
  const router = useRouter()
  const [state, setState] = useState({ advertiser, from, to, view })

  useEffect(() => {
    setState({ advertiser, from, to, view })
  }, [advertiser, from, to, view])

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const params = new URLSearchParams({
      from: state.from,
      to: state.to,
      view: state.view,
    })

    if (state.advertiser) params.set('advertiser', state.advertiser)

    router.push(`/admin/ads-report?${params.toString()}`)
  }

  return (
    <form className="akarat-report__controls" onSubmit={submit}>
      <div className="akarat-report__field">
        <span className="akarat-report__label">{copy.period}</span>
        <div className="akarat-report__range">
          <label>
            <span>{copy.from}</span>
            <input
              max={state.to}
              onChange={(event) => setState((current) => ({ ...current, from: event.target.value }))}
              type="date"
              value={state.from}
            />
          </label>
          <label>
            <span>{copy.to}</span>
            <input
              min={state.from}
              onChange={(event) => setState((current) => ({ ...current, to: event.target.value }))}
              type="date"
              value={state.to}
            />
          </label>
        </div>
      </div>

      <div className="akarat-report__field">
        <span className="akarat-report__label">{copy.advertiser}</span>
        <select
          onChange={(event) =>
            setState((current) => ({ ...current, advertiser: event.target.value }))
          }
          value={state.advertiser}
        >
          <option value="">{copy.allAdvertisers}</option>
          {advertisers.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </div>

      <div className="akarat-report__field">
        <span className="akarat-report__label">{copy.title}</span>
        <div className="akarat-report__segmented" role="group">
          <button
            className={state.view === 'ads' ? 'is-active' : undefined}
            onClick={() => setState((current) => ({ ...current, view: 'ads' }))}
            type="button"
          >
            {copy.adsView}
          </button>
          <button
            className={state.view === 'advertisers' ? 'is-active' : undefined}
            onClick={() => setState((current) => ({ ...current, view: 'advertisers' }))}
            type="button"
          >
            {copy.advertisersView}
          </button>
        </div>
      </div>

      <button className="akarat-report__submit" type="submit">
        {copy.apply}
      </button>
    </form>
  )
}
