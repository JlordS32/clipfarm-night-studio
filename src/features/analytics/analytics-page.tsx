import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { streamersQuery } from '../streamers'
import { QueryError } from '../../shared/feedback'
import { analyticsQuery } from './api'
import { DashboardFigures } from './figures'
import { maxRangeDays, presetRange, presets, shiftDate, timezone, validRange } from './filters'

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
    <section className="grid gap-6">
      <header>
        <h1 className="text-3xl font-medium tracking-tight">Dashboard</h1>
        <p className="mt-1 text-muted-foreground">Track recording yield, scan coverage, and production turnaround.</p>
      </header>
      <form onSubmit={apply} className="grid gap-3 rounded-md border bg-card p-4">
        <div className="flex flex-wrap gap-2" aria-label="Date presets">
          {presets.map((days) => <button type="button" key={days} className="rounded border px-3 py-1.5 text-sm hover:bg-muted"
            onClick={() => {
              const next = { ...draft, ...presetRange(days) }
              setError('')
              setDraft(next)
              setFilters(next)
            }}>Last {days} days</button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto] xl:items-end">
          <label className="grid min-w-0 gap-1 text-sm">From<input type="date" required value={draft.start}
            onChange={(event) => setDraft({ ...draft, start: event.target.value })} className="rounded border bg-background px-2 py-2" /></label>
          <label className="grid min-w-0 gap-1 text-sm">Through<input type="date" required value={draft.end}
            onChange={(event) => setDraft({ ...draft, end: event.target.value })} className="rounded border bg-background px-2 py-2" /></label>
          <label className="grid min-w-0 gap-1 text-sm">Platform<select value={draft.provider}
            onChange={(event) => setDraft({ ...draft, provider: event.target.value })} className="rounded border bg-background px-2 py-2">
            <option value="">All platforms</option><option value="youtube">YouTube</option><option value="twitch">Twitch</option>
          </select></label>
          <label className="grid min-w-0 gap-1 text-sm">Streamer<select value={draft.profile_id}
            onChange={(event) => setDraft({ ...draft, profile_id: event.target.value })} className="rounded border bg-background px-2 py-2">
            <option value="">All streamers</option>
            {profiles.data?.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
          </select></label>
          <button type="submit" className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Apply filters</button>
        </div>
        {profiles.isError && <QueryError query={profiles} what="the streamer list" />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </form>
      <p className="text-sm text-muted-foreground">{filters.start} to {filters.end} · {timezone} · Recording scans</p>
      {query.isPending && <p role="status">Loading analytics…</p>}
      {query.isError && <QueryError query={query} what="analytics" />}
      {query.data && <DashboardFigures data={query.data} />}
    </section>
  )
}
