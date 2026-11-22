import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { activityQuery } from './api'
import { describe, routineKinds } from './describe'

const shownCount = 15
export function ActivityFeed() {
  const query = useQuery(activityQuery)
  const events = (query.data ?? []).filter((event) => !routineKinds.has(event.kind)).slice(0, shownCount)
  return (
    <section className="activity-feed" aria-labelledby="activity-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="activity-heading" className="font-medium">Activity</h2>
        <Link className="text-sm text-muted-foreground hover:text-ink" to="/activity">View all activity →</Link>
      </div>
      {query.isPending && <p role="status" className="mt-2 text-sm text-muted-foreground">Loading activity…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && events.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing has happened yet.</p>}
      {events.length > 0 && <ol className="mt-3 border-l border-line pl-3">
        {events.map((event) => {
          const entry = describe(event)
          return <li className="pb-3 text-sm last:pb-0" key={event.id}>
            {entry.to ? <Link className="text-ink hover:underline" to={entry.to}>{entry.text}</Link> : <span>{entry.text}</span>}
            <time dateTime={event.created_at} className="mt-0.5 block text-xs text-muted-foreground">{dateLabel(event.created_at)}</time>
          </li>
        })}
      </ol>}
    </section>
  )
}
