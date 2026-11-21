import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { dateLabel, label } from '../../shared/presentation'
import { recentScansQuery, scanPages, type ScanSummary } from './api'
import { recordingTitle, scanLabels } from './presentation'

function RecordingRows({ scans }: { scans: ScanSummary[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
      {scans.map((scan) => <li key={scan.id}>
        <Link className="grid gap-0.5 px-4 py-3 hover:bg-white/[0.03] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-4" to={`/recordings/${encodeURIComponent(scan.id)}`}>
          <span className="min-w-0">
            <span className="block truncate font-medium">{recordingTitle(scan)}</span>
            {scan.name && scan.creator && <span className="block truncate text-xs text-muted">{scan.creator}</span>}
          </span>
          <span className="text-sm text-muted sm:text-right">
            {scanLabels[scan.state] ?? label(scan.state)} · {scan.candidate_count} moments
            <span className="block text-xs">{dateLabel(scan.created_at)}</span>
          </span>
        </Link>
      </li>)}
    </ul>
  )
}

export function RecentRecordings() {
  const query = useQuery(recentScansQuery)
  return (
    <section aria-labelledby="recent-recordings">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="recent-recordings" className="font-semibold">Recent recordings</h2>
        <Link className="text-sm text-muted hover:text-ink" to="/recordings">View all recordings →</Link>
      </div>
      {query.isPending && <p role="status" className="text-muted">Loading recordings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && query.data.length === 0 && <p className="text-muted">No recordings yet. Paste a link above to start.</p>}
      {query.isSuccess && query.data.length > 0 && <RecordingRows scans={query.data} />}
    </section>
  )
}

export function RecordingsListPage() {
  const query = useInfiniteQuery(scanPages)
  const scans = [...new Map(query.data?.pages.flat().map((scan) => [scan.id, scan])).values()]
  return (
    <section className="mx-auto grid max-w-4xl gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Recordings</h1>
          <p className="mt-1 text-muted">Every recording you have scanned, newest first.</p>
        </div>
        <Link className="action primary" to="/">Find moments in a new recording</Link>
      </div>
      {query.isPending && <p role="status" className="text-muted">Loading recordings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && scans.length === 0 && <p className="text-muted">No recordings yet.</p>}
      {scans.length > 0 && <RecordingRows scans={scans} />}
      {query.hasNextPage && <button className="action justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
      </button>}
    </section>
  )
}
