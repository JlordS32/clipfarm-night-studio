import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { apiErrorMessage } from '../../shared/api'
import { clipPages, type Clip } from './api'

const succeededState = 'succeeded'
const closedDispositions = new Set(['reject', 'changes_requested'])
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function clipStatus(clip: Clip) {
  if (clip.approved_revision_id === clip.current_revision_id) return 'Approved'
  if (clip.disposition === 'reject') return 'Rejected'
  if (clip.disposition === 'changes_requested') return 'Changes requested'
  if (clip.state === succeededState) return 'Ready to inspect'
  return clip.state.replaceAll('_', ' ')
}

function clipLink(clip: Clip) {
  return `/clips/${encodeURIComponent(clip.run_id)}`
}

export function ReviewQueue() {
  const query = useInfiniteQuery(clipPages)
  const next = query.data?.pages.flat().find(
    (clip) => clip.state === succeededState && clip.approved_revision_id !== clip.current_revision_id &&
      !closedDispositions.has(clip.disposition ?? ''),
  )

  return (
    <section className="relative isolate overflow-hidden rounded-xl border border-line bg-studio px-5 py-7 sm:px-8 sm:py-9">
      <img className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-3/4 object-cover object-right opacity-40 sm:w-3/5 sm:opacity-75" src="/nightfall.webp" alt="" />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-studio from-30% via-studio/75 via-55% to-transparent" />
      <h1 className="text-3xl font-semibold tracking-tight">Review queue</h1>
      <p className="mt-2 max-w-xs text-muted">Inspect the latest cuts from your ClipFarm library.</p>
      {next && <Link className="mt-5 inline-flex rounded-md bg-violet px-4 py-2 font-semibold text-ground" to={clipLink(next)}>Open a clip</Link>}
    </section>
  )
}

export function ClipLibrary() {
  const query = useInfiniteQuery(clipPages)
  const clips = [...new Map(query.data?.pages.flat().map((clip) => [clip.run_id, clip])).values()]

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
          <button className="mt-3 font-semibold text-violet" type="button" onClick={() => void query.refetch()}>Try again</button>
        </div>
      )}
      {query.isSuccess && clips.length === 0 && (
        <p className="rounded-lg border border-dashed border-line p-5 text-muted">No rendered clips yet. New clips appear here after the backend renders them.</p>
      )}
      {clips.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clips.map((clip) => (
            <li key={clip.run_id}>
              <Link className="block rounded-lg border border-line bg-panel p-4 hover:border-violet" to={clipLink(clip)}>
                <span className="block text-xs font-medium text-cyan capitalize">{clipStatus(clip)}</span>
                <span className="mt-1 block font-semibold">Clip {clip.current_revision_id}</span>
                <time dateTime={clip.created_at} className="mt-1 block text-sm text-muted">{dateFormat.format(new Date(clip.created_at))}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <button className="mt-4 rounded-md border border-line px-3 py-2 text-violet disabled:opacity-50" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
        </button>
      )}
    </section>
  )
}
