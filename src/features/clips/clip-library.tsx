import { useEffect, useSyncExternalStore } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { QueryError } from '../../shared/feedback'
import { isTyping } from '../../shared/keyboard'
import { clipPages, type Clip } from './api'
import { ClipCard } from './clip-card'
import { ClipReview } from './clip-playback'
import { clipLink, reviewGroup } from './presentation'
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

function loadedClips(pages: Clip[][] | undefined) {
  return [...new Map(pages?.flat().map((clip) => [clip.run_id, clip])).values()]
}

function isTab(value: string | null): value is Tab {
  return tabs.some((tab) => tab.id === value)
}

export function ClipsPage() {
  const query = useInfiniteQuery(clipPages)
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useWideLayout()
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
  const position = active ? visible.indexOf(active) : -1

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
  function decided() {
    if (window.location.pathname !== location.pathname || window.location.search !== location.search) return
    update({ status: 'review', clip: (visible[position + 1] ?? visible[position - 1])?.run_id ?? null })
  }

  useEffect(() => {
    if (!wide) return
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      const offset = event.key === nextKey ? 1 : event.key === previousKey ? -1 : 0
      const target = visible[position + offset]
      if (!offset || !target) return
      event.preventDefault()
      select(target)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  return (
    <section className="grid gap-5" aria-labelledby="clips-heading" aria-busy={query.isPending}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="clips-heading" className="text-3xl font-medium tracking-tight">Clips</h1>
        {clips.length > 0 && <Input className="w-full sm:w-64" type="search" aria-label="Find a clip" placeholder="Search"
          value={search} onChange={(event) => update({ q: event.target.value, clip: null })} />}
      </div>

      <nav className="flex flex-wrap gap-x-6 border-b border-line" aria-label="Review status">
        {tabs.map((item) => <button key={item.id} type="button" aria-pressed={item.id === tab}
          className="-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-ink aria-pressed:border-primary aria-pressed:text-ink"
          onClick={() => update({ status: item.id, clip: null })}>
          {item.label} <span className="ml-1 tabular-nums text-muted-foreground">{counts[item.id]}</span>
        </button>)}
      </nav>

      {query.isPending && <p role="status" className="text-muted-foreground">Loading clips…</p>}
      <QueryError query={query} what="clips" />
      {query.isSuccess && visible.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">
        {query.hasNextPage ? 'No loaded clips match your filters.' : term ? 'No clips match your search.' : emptyTabs[tab]}
      </p>}

      {visible.length > 0 && <div className="grid gap-6 lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)] lg:items-start">
        <div className="grid min-w-0 content-start gap-3">
          <ul className="overflow-hidden rounded-lg border border-line bg-panel" aria-label="Clips">
            {visible.map((clip) => <ClipCard key={clip.run_id} clip={clip}
              selected={wide && clip.run_id === active?.run_id}
              select={() => (wide ? select(clip) : void navigate(clipLink(clip)))} />)}
          </ul>
          {wide && <p className="text-xs text-muted-foreground">
            <kbd className="keycap">J</kbd> next · <kbd className="keycap">K</kbd> previous · <kbd className="keycap">A</kbd> approve · <kbd className="keycap">R</kbd> reject · <kbd className="keycap">C</kbd> request changes
          </p>}
        </div>
        {wide && active && <div className="grid min-w-0 gap-2">
          <Link className="justify-self-end text-sm text-muted-foreground hover:text-ink" to={clipLink(active)}>Open clip page</Link>
          <ClipReview key={active.run_id} runId={active.run_id} shortcuts onDecided={tab === 'review' ? decided : undefined} />
        </div>}
      </div>}
      {query.hasNextPage && <Button className="justify-self-start" variant="outline" type="button" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
        {query.isFetchingNextPage ? 'Loading more…' : 'Load more'}
      </Button>}
    </section>
  )
}
