import { useInfiniteQuery } from '@tanstack/react-query'
import { clipPages, loadedClips, reviewGroup } from '../clips'
import { busyStates, loadedRuns, retryStates, runPages } from '../runs'

const badgeRefreshMs = 30_000

function badge(count: number, more: boolean, description: string) {
  return count > 0 ? {
    text: more ? `${count}+` : String(count),
    description: `${more ? 'At least ' : ''}${count} ${description}`,
  } : undefined
}

export function useWorkBadges() {
  // The change stream refreshes loaded pages. A periodic fallback should not replay the entire list history.
  const clips = useInfiniteQuery({
    ...clipPages, refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => state.data?.pages.length === 1 ? badgeRefreshMs : false,
  })
  const jobs = useInfiniteQuery({
    ...runPages, refetchOnWindowFocus: false,
    refetchInterval: ({ state }) => state.data?.pages.length === 1 ? badgeRefreshMs : false,
  })
  const waiting = loadedClips(clips.data?.pages).filter(clip => reviewGroup(clip) === 'ready').length
  const unfinished = loadedRuns(jobs.data?.pages).filter(run => busyStates.has(run.state) || retryStates.has(run.state)).length
  return new Map([
    ['/clips', badge(waiting, clips.hasNextPage, waiting === 1 ? 'clip to review' : 'clips to review')],
    ['/jobs', badge(unfinished, jobs.hasNextPage, unfinished === 1 ? 'active or retryable clip job' : 'active or retryable clip jobs')],
  ])
}
