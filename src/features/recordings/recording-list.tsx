import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { QueryError, ReadNotice } from '../../shared/feedback'
import { dateLabel, label } from '../../shared/presentation'
import { recentScansQuery, recordingLibraryPages, recordingLibraryQuery, type ScanSummary } from './api'
import { recordingTitle, scanStatusLabel } from './presentation'
import { RecordingLibrary, RecordingLibrarySkeleton } from './recording-library'
import { streamersQuery } from '../streamers'
import { Button } from '@/components/ui/button'
import { readLibraryFilters } from './library-criteria'
import { RecordingLibraryFilters } from './library-filters'
import './recording-library.css'

function RecordingRows({ scans }: { scans: ScanSummary[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {scans.map((scan) => <li key={scan.id}>
        <Link className="recording-row" to={`/recordings/${encodeURIComponent(scan.id)}`}>
          <span className="recording-identity">
            <strong>{recordingTitle(scan)}</strong>
            <small>{scan.name && scan.creator && <>{scan.creator} · </>}<time dateTime={scan.created_at}>{dateLabel(scan.created_at)}</time></small>
          </span>
          <span className="recording-state">{scanStatusLabel(scan) ?? label(scan.state)}</span>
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
      {query.isPending && <Loading label="Loading recordings…"><SkeletonRows className="border-y border-line" /></Loading>}
      <QueryError query={query} what="recent recordings" />
      {query.isSuccess && query.data.length === 0 && <p className="text-muted-foreground">No recordings yet. Paste a link above to start.</p>}
      {query.data && query.data.length > 0 && <RecordingRows scans={query.data} />}
    </section>
  )
}

export function RecordingsListPage() {
  const { search } = useLocation()
  const [params, setParams] = useSearchParams()
  const filters = readLibraryFilters(params)
  const query = useInfiniteQuery(recordingLibraryQuery(filters.criteria))
  const needsBackendRestart = query.data?.pages.some(page => page.unavailable) ?? false
  const fallback = useInfiniteQuery({ ...recordingLibraryPages, enabled: needsBackendRestart })
  const library = needsBackendRestart ? fallback : query
  const profiles = useQuery(streamersQuery)
  const scans = [...new Map(library.data?.pages.flatMap(page => page.scans).map((scan) => [scan.id, scan])).values()]
  const filtered = Boolean(filters.q || filters.profile || filters.unassigned || filters.state || filters.provider)

  function update(changes: Record<string, string>) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace: true })
  }

  const clear = () => update({ q: '', profile_id: '', unassigned: '', state: '', provider: '' })
  return (
    <section className="recording-library-page" aria-labelledby="recordings-heading">
      <header className="recording-library-heading">
        <h1 id="recordings-heading">Recordings</h1>
        <Button asChild size="sm"><Link to="/"><Plus aria-hidden="true" />New recording</Link></Button>
      </header>
      <RecordingLibraryFilters filters={filters} profiles={profiles.data?.map(profile => ({ value: profile.id, label: profile.name })) ?? []}
        filtered={filtered} update={update} clear={clear} />
      <ReadNotice query={profiles} what="streamer filters" />
      {needsBackendRestart && <div className="recording-library-empty" role="status">
        <p className="font-medium text-ink">Showing all recordings</p>
        <p>The running backend is an older version. Restart ClipFarm to apply these filters.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>Retry filters</Button>
          <Button variant="ghost" size="sm" onClick={() => update({ q: '', profile_id: '', unassigned: '', state: '', provider: '', sort: '' })}>Reset filters</Button>
        </div>
      </div>}
      {library.isPending && <RecordingLibrarySkeleton />}
      <QueryError query={library} what="recordings" />
      {library.isSuccess && scans.length === 0 && <div className="recording-library-empty">
        <p>{filtered && !needsBackendRestart ? 'No recordings match these filters.' : 'No recordings have been scanned yet.'}</p>
        {filtered && !needsBackendRestart && <Button variant="outline" size="sm" onClick={clear}>Show all recordings</Button>}
      </div>}
      {scans.length > 0 && <>
        <RecordingLibrary scans={scans} profiles={new Map(profiles.data?.map(profile => [profile.id, profile]))} search={search} />
        {library.isFetchingNextPage && <RecordingLibrarySkeleton count={2} more />}
        <footer className="recording-library-footer">
          <span role="status">{scans.length} {scans.length === 1 ? 'recording' : 'recordings'} shown</span>
          {library.hasNextPage && <Button variant="outline" size="sm" type="button" disabled={library.isFetching}
            onClick={() => void library.fetchNextPage()}>{library.isFetchingNextPage ? 'Loading more…' : 'Load more recordings'}</Button>}
        </footer>
      </>}
    </section>
  )
}
