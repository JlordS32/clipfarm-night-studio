import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { dateLabel, label } from '../../shared/presentation'
import { recentScansQuery, scanPages, type ScanSummary } from './api'
import { recordingTitle, scanLabels } from './presentation'
import { Button } from '@/components/ui/button'

function RecordingRows({ scans }: { scans: ScanSummary[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {scans.map((scan) => <li key={scan.id}>
        <Link className="recording-row" to={`/recordings/${encodeURIComponent(scan.id)}`}>
          <span className="recording-identity">
            <strong>{recordingTitle(scan)}</strong>
            <small>{scan.name && scan.creator && <>{scan.creator} · </>}<time dateTime={scan.created_at}>{dateLabel(scan.created_at)}</time></small>
          </span>
          <span className="recording-state">{scanLabels[scan.state] ?? label(scan.state)}</span>
          <span className="recording-count">{scan.candidate_count} moments</span>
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
        <h2 id="recent-recordings" className="font-medium">Recent recordings</h2>
        <Link className="text-sm text-muted-foreground hover:text-ink" to="/recordings">View all recordings →</Link>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading recordings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && query.data.length === 0 && <p className="text-muted-foreground">No recordings yet. Paste a link above to start.</p>}
      {query.isSuccess && query.data.length > 0 && <RecordingRows scans={query.data} />}
    </section>
  )
}

export function RecordingsListPage() {
  const query = useInfiniteQuery(scanPages)
  const scans = [...new Map(query.data?.pages.flat().map((scan) => [scan.id, scan])).values()]
  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Recordings</h1>
          <p className="mt-1 text-muted-foreground">Every recording you have scanned, newest first.</p>
        </div>
        <Button asChild><Link to="/">Find moments in a new recording</Link></Button>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading recordings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && scans.length === 0 && <p className="text-muted-foreground">No recordings yet.</p>}
      {scans.length > 0 && <RecordingRows scans={scans} />}
      {query.hasNextPage && <Button variant="outline" className="justify-self-start" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
      </Button>}
    </section>
  )
}
