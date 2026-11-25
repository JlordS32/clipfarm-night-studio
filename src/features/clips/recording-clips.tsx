import { useEffect, useState } from 'react'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { useInfiniteQuery } from '@tanstack/react-query'
import { QueryError } from '../../shared/feedback'
import { galleryClipQuery } from './api'
import { ClipMomentRow, type ClipMoment } from './clip-card'
import { orderByMoment } from './moment-order'
import { Button } from '@/components/ui/button'

const collapsedCount = 9

// Every clip made from one recording's picked moments, in recording order; these survive rescans.
export function RecordingClips({ scanId, momentOf }: { scanId: string; momentOf: (runId: string) => (ClipMoment & { at: number }) | undefined }) {
  const [expanded, setExpanded] = useState(false)
  const query = useInfiniteQuery(galleryClipQuery('', new URLSearchParams({ scan_id: scanId, sort: 'oldest' })))
  // A recording has few clips, so every page loads first and the order never shifts under the owner.
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])
  const clips = orderByMoment(
    (query.data?.pages.flat() ?? []).map((clip) => ({ clip, moment: momentOf(clip.run_id) })),
    ({ moment }) => moment?.at,
  )
  const shown = expanded ? clips : clips.slice(0, collapsedCount)
  const total = String(clips.length)
  return (
    <section className="panel grid gap-3" aria-labelledby="recording-clips">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="recording-clips" className="font-medium">Clips from this recording {clips.length > 0 && <span className="font-normal text-muted-foreground">{total}</span>}</h2>
        <p className="text-xs text-muted-foreground">Kept when you rescan. New moments stay clear of them.</p>
      </div>
      {query.isPending && <Loading label="Loading clips…"><SkeletonRows count={3} className="rounded-lg border border-line bg-panel" /></Loading>}
      <QueryError query={query} what="this recording's clips" />
      {query.isSuccess && clips.length === 0 && <p className="text-sm text-muted-foreground">No clips yet. Tick moments above and choose Create clips.</p>}
      {shown.length > 0 && <ul className="recording-clips">{shown.map(({ clip, moment }) => <ClipMomentRow key={clip.run_id} clip={clip} moment={moment} />)}</ul>}
      {clips.length > collapsedCount && <Button variant="outline" size="sm" type="button" className="justify-self-start"
        onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show fewer' : `Show all ${total}`}
      </Button>}
    </section>
  )
}
