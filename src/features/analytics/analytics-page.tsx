import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { DatePicker } from '../../shared/date-picker'
import { Select } from '../../shared/select'
import { streamersQuery } from '../streamers'
import { QueryError } from '../../shared/feedback'
import { analyticsQuery } from './api'
import { DashboardFigures, DashboardSkeleton } from './figures'
import { maxRangeDays, presetRange, presets, shiftDate, timezone, validRange } from './filters'
import './analytics.css'

type Filters = ReturnType<typeof presetRange> & { provider: string; profile_id: string }
const platformOptions = [{ value: '', label: 'All platforms' }, { value: 'youtube', label: 'YouTube' }, { value: 'twitch', label: 'Twitch' }]

export function AnalyticsPage() {
  const [filters, setFilters] = useState<Filters>(() => ({ ...presetRange(), provider: '', profile_id: '' }))
  const [draft, setDraft] = useState(filters)
  const [error, setError] = useState('')
  const profiles = useQuery(streamersQuery)
  const params = new URLSearchParams({ start: filters.start, end: shiftDate(filters.end, 1), timezone })
  if (filters.provider) params.set('provider', filters.provider)
  if (filters.profile_id) params.set('profile_id', filters.profile_id)
  const query = useQuery(analyticsQuery(params))

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validRange(draft.start, draft.end)) {
      setError(`Select a date range of 1 to ${maxRangeDays} days.`)
      return
    }
    setError('')
    setFilters(draft)
  }

  return (
    <section className="analytics">
      <header className="analytics-heading">
        <h1>Dashboard</h1>
        <p>Recording scans <span aria-hidden="true">/</span> {filters.start} to {filters.end} <span aria-hidden="true">/</span> {timezone}</p>
      </header>
      <form onSubmit={apply} className="analytics-filters" aria-label="Dashboard filters">
        <div className="analytics-presets" role="group" aria-label="Date presets">
          {presets.map((days) => <Button type="button" variant="ghost" size="sm" key={days}
            aria-pressed={filters.start === presetRange(days).start && filters.end === presetRange(days).end}
            onClick={() => {
              const next = { ...draft, ...presetRange(days) }
              setError('')
              setDraft(next)
              setFilters(next)
            }}>Last {days} days</Button>)}
        </div>
        <div className="analytics-fields">
          <label>From<DatePicker aria-label="From" value={draft.start} max={draft.end}
            onChange={(start) => setDraft({ ...draft, start })} /></label>
          <label>Through<DatePicker aria-label="Through" value={draft.end} min={draft.start}
            onChange={(end) => setDraft({ ...draft, end })} /></label>
          <label>Platform<Select aria-label="Platform" className="mt-0" value={draft.provider} options={platformOptions}
            onChange={(provider) => setDraft({ ...draft, provider })} /></label>
          <label>Streamer<Select aria-label="Streamer" className="mt-0" value={draft.profile_id}
            options={[{ value: '', label: 'All streamers' }, ...(profiles.data ?? []).map((profile) => ({ value: profile.id, label: profile.name }))]}
            onChange={(profile_id) => setDraft({ ...draft, profile_id })} /></label>
          <Button type="submit" variant="outline">Apply filters</Button>
        </div>
        {profiles.isError && <QueryError query={profiles} what="the streamer list" />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
      {query.isPending && <DashboardSkeleton />}
      {query.isError && <QueryError query={query} what="analytics" />}
      {query.data && <DashboardFigures data={query.data} profiles={profiles.data ?? []} />}
    </section>
  )
}
