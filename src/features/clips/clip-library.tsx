import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { apiErrorMessage } from '../../shared/api'
import { clipCardRevision, clipPages, type Clip } from './api'
import { ClipCard } from './clip-card'
import { clipLink, clipTitle, reviewGroup, revisionNumber } from './presentation'

const filterOptions = { all: 'All clips', ready: 'Needs review', reviewed: 'Reviewed', assessing: 'Processing' }

export function ReviewQueue() {
  const query = useInfiniteQuery(clipPages)
  const ready = loadedClips(query.data?.pages).filter((clip) => reviewGroup(clip) === 'ready')
  const next = ready[0]
  const total = `${ready.length} clip${ready.length === 1 ? '' : 's'} ready to review`

  return (
    <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-lg border border-line bg-panel px-4 py-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h1 className="text-sm font-semibold">{query.isPending ? 'Loading review queue…' : query.isError ? 'Review queue unavailable' : total}</h1>
        {next && <NextClip clip={next} />}
      </div>
      {next && <Link className="action primary min-h-9 shrink-0 py-1.5" to={clipLink(next)}>
        Review next clip <span aria-hidden="true">→</span>
      </Link>}
    </section>
  )
}

function NextClip({ clip }: { clip: Clip }) {
  const detail = useQuery(clipCardRevision(clip))
  const revision = detail.data?.revision
  return <p className="min-w-0 truncate text-sm text-muted" title={clipTitle(clip)}>
    <span aria-hidden="true" className="mr-2">·</span>{clipTitle(clip)}{revision != null && ` (Rev ${revisionNumber(revision)})`}
  </p>
}

function loadedClips(pages: Clip[][] | undefined) {
  return [...new Map(pages?.flat().map((clip) => [clip.run_id, clip])).values()]
}

export function ClipLibrary() {
  const query = useInfiniteQuery(clipPages)
  const [params, setParams] = useSearchParams()
  const filter = params.get('status') ?? 'all'
  const search = params.get('q') ?? ''
  const clips = loadedClips(query.data?.pages)
  const term = search.trim().toLowerCase()
  const visible = clips.filter((clip) => (
    (!Object.hasOwn(filterOptions, filter) || filter === 'all' || reviewGroup(clip) === filter) &&
    (!term || `${clip.decision?.title ?? ''} ${clip.current_revision_id} ${clip.run_id}`.toLowerCase().includes(term))
  ))

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <section className="mt-7" aria-labelledby="library-heading" aria-busy={query.isPending}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="library-heading" className="text-lg font-semibold">Clip library</h2>
        {clips.length > 0 && <span className="font-mono text-xs text-muted">{clips.length} loaded</span>}
      </div>
      {query.isPending && <p role="status" className="rounded-lg border border-line bg-panel p-5 text-muted">Loading clips…</p>}
      {query.isError && (
        <div className="rounded-lg border border-line bg-panel p-5" role="alert">
          <p>{apiErrorMessage(query.error)}</p>
          <button className="mt-3 font-semibold text-ink" type="button" onClick={() => void query.refetch()}>Try again</button>
        </div>
      )}
      {query.isSuccess && clips.length === 0 && (
        <p className="rounded-lg border border-dashed border-line p-5 text-muted">No rendered clips yet. New clips appear here after the backend renders them.</p>
      )}
      {clips.length > 0 && (
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-muted">Review status<select className="field" value={Object.hasOwn(filterOptions, filter) ? filter : 'all'} onChange={(event) => updateParam('status', event.target.value === 'all' ? '' : event.target.value)}>
            {Object.entries(filterOptions).map(([value, description]) => <option key={value} value={value}>{description}</option>)}
          </select></label>
          <label className="text-sm text-muted">Find a loaded clip<input className="field" type="search" value={search} onChange={(event) => updateParam('q', event.target.value)} /></label>
        </div>
      )}
      {clips.length > 0 && visible.length === 0 && <p className="panel text-muted">No loaded clips match your filters.</p>}
      {visible.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((clip) => <ClipCard key={clip.run_id} clip={clip} />)}
        </ul>
      )}
      {query.hasNextPage && (
        <button className="action mt-4" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
        </button>
      )}
    </section>
  )
}
