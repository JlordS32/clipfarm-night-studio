import { useInfiniteQuery } from '@tanstack/react-query'
import { clipPages, loadedClips, reviewGroup, type Clip } from '../clips'
import { busyStates, loadedRuns, retryStates, runPages, type Run } from '../runs'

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
  return workBadges(loadedClips(clips.data?.pages), clips.hasNextPage, loadedRuns(jobs.data?.pages), jobs.hasNextPage)
}

// Navigation badges from the loaded pages; `more` means further pages exist, so the count is a lower bound.
export function workBadges(clips: Clip[], moreClips: boolean, runs: Run[], moreRuns: boolean) {
  const waiting = clips.filter(clip => reviewGroup(clip) === 'ready').length
  const unfinished = runs.filter(run => busyStates.has(run.state) || retryStates.has(run.state)).length
  return new Map([
    ['/review', badge(waiting, moreClips, waiting === 1 ? 'clip to review' : 'clips to review')],
    ['/jobs', badge(unfinished, moreRuns, unfinished === 1 ? 'active or retryable clip job' : 'active or retryable clip jobs')],
  ])
}
