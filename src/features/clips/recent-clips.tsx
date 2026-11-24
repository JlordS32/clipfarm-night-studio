import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { QueryError } from '../../shared/feedback'
import { clipPages } from './api'
import { ClipPosters } from './clip-card'
import { PosterSkeletons } from './clip-skeletons'

const recentCount = 9

export function RecentClips() {
  const query = useInfiniteQuery(clipPages)
  const clips = query.data?.pages[0]?.slice(0, recentCount) ?? []
  return (
    <section aria-labelledby="recent-clips">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="recent-clips" className="font-medium">Recent clips</h2>
        <Link className="text-sm text-muted-foreground hover:text-ink" to="/gallery">Open Gallery →</Link>
      </div>
      {query.isPending && <PosterSkeletons count={3} />}
      <QueryError query={query} what="recent clips" />
      {query.isSuccess && clips.length === 0 && <p className="text-muted-foreground">No clips yet. Pick moments in a recording to make some.</p>}
      {clips.length > 0 && <ClipPosters clips={clips} />}
    </section>
  )
}
