import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { dateLabel, label } from '../../shared/presentation'
import { activityQuery, type ActivityEvent } from './api'

const shownCount = 15
// Bookkeeping events that would drown out what the owner cares about.
const hiddenKinds = new Set(['claimed', 'invocation_reserved'])
const stageLabels: Record<string, string> = {
  prepare: 'prepared', select: 'cut chosen by the editor', render: 'rendered', assess: 'checked by the editor',
}
const reviewLabels: Record<string, string> = {
  approve: 'Clip approved', reject: 'Clip rejected', changes_requested: 'Changes requested on a clip',
}

type Entry = { text: string; to?: string }

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function describe(event: ActivityEvent): Entry {
  const data = event.data
  const recording = text(data.scan_id) ? `/recordings/${encodeURIComponent(text(data.scan_id))}` : undefined
  const run = event.run_id ? `/runs/${encodeURIComponent(event.run_id)}` : undefined
  const name = text(data.name) || 'a recording'
  switch (event.kind) {
    case 'scan_created': return { text: `Scan started: ${name}`, to: recording }
    case 'scan_finished': {
      const moments = typeof data.moments === 'number' ? data.moments : 0
      const outcomes: Record<string, string> = {
        ready: `Found ${moments} moments in ${name}`,
        no_candidates: `No moments found in ${name}`,
        partial: `Partly scanned ${name}: ${moments} moments`,
        failed: `Scan failed: ${name}`,
        cancelled: `Scan stopped: ${name}`,
      }
      return { text: outcomes[text(data.state)] ?? `Scan finished: ${name}`, to: recording }
    }
    case 'submitted': return { text: 'Clip job queued', to: run }
    case 'completed': {
      const stage = text(data.stage)
      return { text: `Clip ${stageLabels[stage] ?? `${stage} finished`}`, to: stage === 'assess' ? `/clips/${encodeURIComponent(event.run_id ?? '')}` : run }
    }
    case 'failed': return { text: `Clip job stopped: ${label(text(data.state))} at ${text(data.stage) || 'a stage'}`, to: run }
    case 'reviewed': return { text: reviewLabels[text(data.action)] ?? 'Clip reviewed', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'settings_updated': {
      const changed = Array.isArray(data.changed) ? data.changed.map((item) => label(String(item))).join(', ') : ''
      return { text: changed ? `Settings changed: ${changed}` : 'Settings changed', to: '/settings' }
    }
    case 'account_state': return { text: `Editorial account ${label(text(data.state))}` }
    case 'account_resumed': return { text: 'Editorial account resumed' }
    default: return { text: label(event.kind).replace(/^./, (first) => first.toUpperCase()), to: run }
  }
}

export function ActivityFeed() {
  const query = useQuery(activityQuery)
  const events = (query.data ?? []).filter((event) => !hiddenKinds.has(event.kind)).slice(0, shownCount)
  return (
    <section className="activity-feed" aria-labelledby="activity-heading">
      <h2 id="activity-heading" className="font-semibold">Activity</h2>
      {query.isPending && <p role="status" className="mt-2 text-sm text-muted">Loading activity…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && events.length === 0 && <p className="mt-2 text-sm text-muted">Nothing has happened yet.</p>}
      {events.length > 0 && <ol className="mt-3 border-l border-line pl-3">
        {events.map((event) => {
          const entry = describe(event)
          return <li className="pb-3 text-sm last:pb-0" key={event.id}>
            {entry.to ? <Link className="text-ink hover:underline" to={entry.to}>{entry.text}</Link> : <span>{entry.text}</span>}
            <time dateTime={event.created_at} className="mt-0.5 block text-xs text-muted">{dateLabel(event.created_at)}</time>
          </li>
        })}
      </ol>}
    </section>
  )
}
