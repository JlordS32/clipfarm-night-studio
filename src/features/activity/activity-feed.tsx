import { useQuery } from '@tanstack/react-query'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { Link } from 'react-router'
import { QueryError, ReadNotice } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { activityQuery } from './api'
import { categoryChip, categoryOf } from './categories'
import { describe, routineKinds } from './describe'
import { useActivityOwners } from './use-activity-owners'

const shownCount = 15
export function ActivityFeed() {
  const query = useQuery(activityQuery)
  const { ownersOf, failedContext } = useActivityOwners()
  const events = (query.data ?? []).filter((event) => !routineKinds.has(event.kind)).slice(0, shownCount)
  return (
    <section className="activity-feed" aria-labelledby="activity-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="activity-heading" className="font-medium">Activity</h2>
        <Link className="text-sm text-muted-foreground hover:text-ink" to="/activity">View all activity →</Link>
      </div>
      {query.isPending && <Loading label="Loading activity…"><SkeletonRows count={3} className="rounded-lg border border-line bg-panel" /></Loading>}
      <QueryError query={query} what="recent activity" />
      {failedContext && events.length > 0 && <ReadNotice query={failedContext} what="some activity context" />}
      {query.isSuccess && events.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nothing has happened yet.</p>}
      {events.length > 0 && <ol className="mt-3 border-l border-line pl-3">
        {events.map((event) => {
          const entry = describe(event)
          const category = categoryOf(event)
          const { recording, clip } = ownersOf(event)
          // The recording and clip the event belongs to, unless the event text already names it.
          const context = [recording?.title, clip?.title].filter((name): name is string => !!name && !entry.text.includes(name))
          return <li className="pb-3 text-sm last:pb-0" key={event.id} data-category={category}>
            <span className="grid min-w-0 gap-0.5">
              {entry.to ? <Link className="truncate text-ink hover:underline" to={entry.to}>{entry.text}</Link> : <span className="truncate">{entry.text}</span>}
              <span className="truncate text-xs text-muted-foreground">
                <span className="event-label">{categoryChip(category)}</span>{context.length > 0 && <> · {context.join(' · ')}</>}
              </span>
            </span>
            <time dateTime={event.created_at} className="text-xs text-muted-foreground">{dateLabel(event.created_at)}</time>
          </li>
        })}
      </ol>}
    </section>
  )
}
