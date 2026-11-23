import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { streamersQuery } from '../streamers'
import { QueryError } from '../../shared/feedback'
import { analyticsQuery } from './api'
import { DashboardFigures } from './figures'
import { maxRangeDays, presetRange, presets, shiftDate, timezone, validRange } from './filters'
import './analytics.css'

type Filters = ReturnType<typeof presetRange> & { provider: string; profile_id: string }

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
          <label>From<Input type="date" required value={draft.start}
            onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
          <label>Through<Input type="date" required value={draft.end}
            onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></label>
          <label>Platform<select value={draft.provider}
            onChange={(event) => setDraft({ ...draft, provider: event.target.value })}>
            <option value="">All platforms</option><option value="youtube">YouTube</option><option value="twitch">Twitch</option>
          </select></label>
          <label>Streamer<select value={draft.profile_id}
            onChange={(event) => setDraft({ ...draft, profile_id: event.target.value })}>
            <option value="">All streamers</option>
            {profiles.data?.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
          </select></label>
          <Button type="submit" variant="outline">Apply filters</Button>
        </div>
        {profiles.isError && <QueryError query={profiles} what="the streamer list" />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
      {query.isPending && <p role="status">Loading analytics…</p>}
      {query.isError && <QueryError query={query} what="analytics" />}
      {query.data && <DashboardFigures data={query.data} profiles={profiles.data ?? []} />}
    </section>
  )
}
