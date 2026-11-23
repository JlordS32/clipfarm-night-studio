import { useInfiniteQuery } from '@tanstack/react-query'
import { QueryError } from '../../shared/feedback'
import { galleryClipQuery } from './api'
import { ClipPosters } from './clip-card'
import { Button } from '@/components/ui/button'

// Every clip made from one recording's picked moments; these survive rescans.
export function RecordingClips({ scanId }: { scanId: string }) {
  const query = useInfiniteQuery(galleryClipQuery('', new URLSearchParams({ scan_id: scanId, sort: 'oldest' })))
  const clips = query.data?.pages.flat() ?? []
  return (
    <section className="panel grid gap-3" aria-labelledby="recording-clips">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="recording-clips" className="font-medium">Clips from this recording {clips.length > 0 && <span className="text-muted-foreground">{clips.length}{query.hasNextPage ? '+' : ''}</span>}</h2>
        <p className="text-xs text-muted-foreground">Kept when you rescan. New moments stay clear of them.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading clips…</p>}
      <QueryError query={query} what="this recording's clips" />
      {query.isSuccess && clips.length === 0 && <p className="text-muted-foreground">No clips yet. Tick moments above and choose Create clips.</p>}
      {clips.length > 0 && <ClipPosters clips={clips} />}
      {query.hasNextPage && <Button variant="outline" type="button" className="justify-self-start" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>Load more clips</Button>}
    </section>
  )
}
