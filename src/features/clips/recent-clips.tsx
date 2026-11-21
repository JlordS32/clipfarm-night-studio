import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { clipPages } from './api'
import { ClipCard } from './clip-card'

const recentCount = 6

export function RecentClips() {
  const query = useInfiniteQuery(clipPages)
  const clips = query.data?.pages[0]?.slice(0, recentCount) ?? []
  return (
    <section aria-labelledby="recent-clips">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="recent-clips" className="font-semibold">Recent clips</h2>
        <Link className="text-sm text-muted hover:text-ink" to="/clips">View all clips →</Link>
      </div>
      {query.isPending && <p role="status" className="text-muted">Loading clips…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && clips.length === 0 && <p className="text-muted">No clips yet. Pick moments in a recording to make some.</p>}
      {clips.length > 0 && <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {clips.map((clip) => <ClipCard key={clip.run_id} clip={clip} />)}
      </ul>}
    </section>
  )
}
