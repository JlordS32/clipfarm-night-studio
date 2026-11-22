import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { dateLabel, sentence } from '../../shared/presentation'
import { Select } from '../../shared/select'
import { activityPages } from './api'
import { describe, routineKinds } from './describe'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

export function ActivityPage() {
  const query = useInfiniteQuery(activityPages)
  const [params, setParams] = useSearchParams()
  const kind = params.get('event') ?? ''
  const routine = params.get('routine') === '1'
  const events = [...new Map(query.data?.pages.flat().map(event => [event.id, event])).values()]
  const kinds = [...new Set(events.map(event => event.kind))].filter(value => routine || !routineKinds.has(value)).sort()
  const visible = events.filter(event => (routine || !routineKinds.has(event.kind)) && (!kind || event.kind === kind))

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-medium">Activity</h1>
        <p className="mt-1 text-muted-foreground">Everything the backend recorded: scans, clip jobs, reviews, settings and account changes, newest first.</p>
      </div>
      <div className="flex flex-wrap items-end gap-6">
        <label className="grid w-64 gap-1 text-sm text-muted-foreground">Event type
          <Select value={kind} className="mt-0" onChange={(value) => update('event', value)}
            options={[{ value: '', label: 'All events' }, ...kinds.map(value => ({ value, label: sentence(value) }))]} />
        </label>
        <label className="flex h-10 items-center gap-3 text-sm text-muted-foreground">
          <Switch checked={routine} onCheckedChange={(checked) => update('routine', checked ? '1' : '')} />
          Show routine events
        </label>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading activity…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">No matching events in the loaded history.</p>}
      {visible.length > 0 && <ol className="activity-feed rounded-lg border border-line bg-panel py-4 pr-5 pl-9" aria-label="Activity history">
        {visible.map(event => {
          const entry = describe(event)
          return <li className="py-2 text-sm" key={event.id}>
            <span className="grid gap-0.5">
              {entry.to ? <Link className="text-ink hover:underline" to={entry.to}>{entry.text}</Link> : <span>{entry.text}</span>}
              <span className="text-xs text-muted-foreground">{sentence(event.kind)}</span>
            </span>
            <time dateTime={event.created_at} className="text-xs text-muted-foreground">{dateLabel(event.created_at)}</time>
          </li>
        })}
      </ol>}
      {query.hasNextPage && <Button variant="outline" className="justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading…' : 'Load older events'}
      </Button>}
    </section>
  )
}
