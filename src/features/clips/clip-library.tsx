import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { ClipQueueSkeleton, ClipReviewSkeleton } from './clip-skeletons'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Search } from 'lucide-react'
import { QueryError } from '../../shared/feedback'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { isTyping } from '../../shared/keyboard'
import { clipListQuery, clipQuery, type Clip } from './api'
import { ProfileFilter, useProfileFilter } from '../streamers'
import { RejectedCleanup } from './rejected-cleanup'
import { ClipCard } from './clip-card'
import { ClipReview } from './clip-playback'
import { clipLink, loadedClips, reviewGroup } from './presentation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Tab = 'review' | 'approved' | 'rejected' | 'all'
const tabs: { id: Tab; label: string; matches: (clip: Clip) => boolean }[] = [
  { id: 'review', label: 'To review', matches: (clip) => reviewGroup(clip) === 'ready' },
  { id: 'approved', label: 'Approved', matches: (clip) => clip.approved_revision_id === clip.current_revision_id },
  { id: 'rejected', label: 'Rejected', matches: (clip) => clip.disposition === 'reject' },
  { id: 'all', label: 'All', matches: () => true },
]
// Older links used the review filter names of the clip library.
const legacyTabs = new Map<string, Tab>([['ready', 'review'], ['reviewed', 'approved'], ['assessing', 'all']])
const emptyTabs: Record<Tab, string> = {
  review: 'Nothing waiting for review. New clips appear here once they are rendered and assessed.',
  approved: 'No approved clips yet.',
  rejected: 'No rejected clips.',
  all: 'No rendered clips yet. New clips appear here after the backend renders them.',
}
const nextKey = 'j'
const previousKey = 'k'

// The list and its review pane sit side by side from this width; narrower screens open each clip on its own page.
const wideLayout = '(min-width: 1024px)'
function subscribeToLayout(change: () => void) {
  const media = window.matchMedia(wideLayout)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
function useWideLayout() {
  return useSyncExternalStore(subscribeToLayout, () => window.matchMedia(wideLayout).matches)
}

function isTab(value: string | null): value is Tab {
  return tabs.some((tab) => tab.id === value)
}

export function ClipsPage() {
  const cache = useQueryClient()
  const profileId = useProfileFilter()
  const listQuery = clipListQuery(profileId)
  const query = useInfiniteQuery(listQuery)
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useWideLayout()
  const queue = useRef<HTMLUListElement>(null)
  const clips = loadedClips(query.data?.pages)
  const counts = Object.fromEntries(tabs.map((tab) => [tab.id, clips.filter(tab.matches).length])) as Record<Tab, number>
  const requested = params.get('status')
  const tab: Tab = isTab(requested) ? requested : legacyTabs.get(requested ?? '') ?? (counts.review > 0 ? 'review' : 'all')
  const search = params.get('q') ?? ''
  const term = search.trim().toLowerCase()
  const matches = tabs.find((item) => item.id === tab)?.matches ?? (() => true)
  const visible = clips.filter((clip) => matches(clip) &&
    (!term || `${clip.decision?.title ?? ''} ${clip.current_revision_id} ${clip.run_id}`.toLowerCase().includes(term)))
  const active = visible.find((clip) => clip.run_id === params.get('clip')) ?? visible[0]
  const activeRunId = active?.run_id
  const position = active ? visible.indexOf(active) : -1

  useEffect(() => {
    if (!wide || !activeRunId) return
    queue.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeRunId, wide])

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  function select(clip: Clip | undefined) {
    if (clip) update({ clip: clip.run_id })
  }

  // A decision takes the clip out of To review, so the next one takes its place. The tab stays put after the last one
  // instead of falling back to All.
  function advanceWithinTab() {
    if (window.location.pathname !== location.pathname || window.location.search !== location.search) return
    update({ status: tab, clip: (visible[position + 1] ?? visible[position - 1])?.run_id ?? null })
  }

  function removed(runId: string) {
    cache.removeQueries({ queryKey: clipQuery(runId).queryKey, exact: true })
    cache.setQueryData(listQuery.queryKey, (data) => data && {
      ...data, pages: data.pages.map(page => page.filter(clip => clip.run_id !== runId)),
    })
    advanceWithinTab()
  }

  useLayoutEffect(() => {
    if (!wide) return
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      const offset = event.key === nextKey ? 1 : event.key === previousKey ? -1 : 0
      const target = visible[position + offset]
      if (!offset || !target) return
      event.preventDefault()
      select(target)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  const loadMore = query.hasNextPage && <Button className="justify-self-start" variant="outline" size="sm" type="button"
    disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
    {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
  </Button>
  const showBrowseKeys = wide && visible.length > 1

  return (
    <section className="grid gap-4" aria-labelledby="clips-heading" aria-busy={query.isPending}>
      <h1 id="clips-heading" className="text-3xl">Review</h1>

      <div className="clips-toolbar">
        <nav className="flex min-w-0 flex-wrap gap-x-4 sm:gap-x-6" aria-label="Review status">
          {tabs.map((item) => <button key={item.id} type="button" aria-pressed={item.id === tab}
            className="clip-filter"
            onClick={() => update({ status: item.id, clip: null })}>
            {item.label} <span className="ml-1.5 tabular-nums text-muted-foreground">{counts[item.id]}</span>
          </button>)}
        </nav>
        <ProfileFilter />
        {clips.length > 0 && <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input className="h-9 pl-9" type="search" aria-label="Find a clip" placeholder="Search clips"
            value={search} onChange={(event) => update({ q: event.target.value, clip: null })} />
        </div>}
      </div>

      {tab === 'rejected' && counts.rejected > 0 && <RejectedCleanup />}
      {query.isPending && <div className="clips-grid"><div className="clips-queue"><ClipQueueSkeleton /></div>{wide && <ClipReviewSkeleton />}</div>}
      <QueryError query={query} what="clips" />
      {query.isSuccess && !query.isFetchingNextPage && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">
        {query.hasNextPage ? 'No loaded clips match your filters.' : term ? 'No clips match your search.' : emptyTabs[tab]}
      </p>}

      {visible.length > 0 && <div className="clips-grid">
        <div className="clips-queue">
          <ul ref={queue} className="divide-y divide-line" aria-label="Clips">
            {visible.map((clip) => <ClipCard key={clip.run_id} clip={clip}
              selected={wide && clip.run_id === active?.run_id}
              showStatus={tab === 'all'}
              select={() => (wide ? select(clip) : void navigate(clipLink(clip)))} />)}
          </ul>
          {query.isFetchingNextPage && <ClipQueueSkeleton count={2} />}
          {(showBrowseKeys || loadMore) && <div className="clips-queue-footer">
            {loadMore}
            {showBrowseKeys && <p className="flex flex-wrap gap-x-4 gap-y-2">
              <span><kbd className="keycap">J</kbd> Next</span>
              <span><kbd className="keycap">K</kbd> Previous</span>
            </p>}
          </div>}
        </div>
        {wide && active && <div className="min-w-0">
          <SectionErrorBoundary key={active.run_id} what="the selected clip">
            <ClipReview runId={active.run_id} onDeleted={removed} onDecided={tab === 'review' ? advanceWithinTab : undefined} />
          </SectionErrorBoundary>
        </div>}
      </div>}
      {visible.length === 0 && query.isFetchingNextPage && <ClipQueueSkeleton count={2} />}
      {visible.length === 0 && loadMore}
    </section>
  )
}
