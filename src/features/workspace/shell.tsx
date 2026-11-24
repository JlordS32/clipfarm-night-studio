import './carbon.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { recentScansQuery, recordingLibraryPages, recordingTitle } from '../recordings'
import { clipPages, clipLink, clipTitle } from '../clips'
import { dashboardDestination, destinationGroups, destinations, keyboardShortcut, recordingsDestination, settingsDestination, type Destination } from './navigation'
import { useWorkBadges } from './use-work-badges'
import { ReadNotice } from '../../shared/feedback'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { dateLabel } from '../../shared/presentation'
import { Button } from '@/components/ui/button'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
}

const recordingLink = (id: string) => '/recordings/' + encodeURIComponent(id)
const navScrollMargin = 4
const scrollStep = 0.75

function useWorkspaceRail(pathname: string) {
  const navigation = useRef<HTMLElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useEffect(() => {
    const nav = navigation.current
    if (!nav) return
    let frame = 0
    const measure = () => {
      const left = nav.scrollLeft > 1
      const right = nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 1
      setEdges(previous => previous.left === left && previous.right === right ? previous : { left, right })
    }
    const revealActive = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const active = nav.querySelector('[aria-current="page"]')
        if (active && nav.scrollWidth > nav.clientWidth) {
          const rail = nav.getBoundingClientRect()
          const link = active.getBoundingClientRect()
          const delta = link.right > rail.right - navScrollMargin
            ? link.right - rail.right + navScrollMargin
            : Math.min(0, link.left - rail.left - navScrollMargin)
          if (delta) nav.scrollLeft += delta
        }
        measure()
      })
    }
    const observer = new ResizeObserver(revealActive)
    observer.observe(nav)
    for (const link of nav.querySelectorAll('a')) observer.observe(link)
    nav.addEventListener('scroll', measure, { passive: true })
    revealActive()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      nav.removeEventListener('scroll', measure)
    }
  }, [pathname])

  function scroll(direction: -1 | 1) {
    const nav = navigation.current
    if (nav) nav.scrollBy({ left: direction * nav.clientWidth * scrollStep })
  }

  return { navigation, edges, scroll }
}

// Ctrl+K search over pages and the recordings and clips loaded so far; cmdk filters and moves the selection.
function WorkspaceSearch({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const navigate = useNavigate()
  const scans = useInfiniteQuery({ ...recordingLibraryPages, enabled: open })
  const clips = useInfiniteQuery({ ...clipPages, enabled: open })
  const unique = <T extends { path: string }>(items: T[]) => [...new Map(items.map(item => [item.path, item])).values()]
  const groups = [
    { heading: 'Pages', kind: 'page', items: destinations.map(item => ({ path: item.path, label: item.label })) },
    { heading: 'Recordings', kind: 'recording', items: unique((scans.data?.pages.flatMap(page => page.scans) ?? []).map(r => ({ path: recordingLink(r.id), label: recordingTitle(r) }))) },
    { heading: 'Clips', kind: 'clip', items: unique((clips.data?.pages.flat() ?? []).map(c => ({ path: clipLink(c), label: clipTitle(c) }))) },
  ]
  const go = (path: string) => {
    setOpen(false)
    void navigate(path)
  }
  return <CommandDialog open={open} onOpenChange={setOpen} title="Search workspace" description="Find a page, recording or clip"
    className="border-line-hover bg-popover sm:max-w-xl">
    <CommandInput aria-label="Search pages, recordings and clips" placeholder="Find a page, recording or clip…" />
    <CommandList>
      <CommandEmpty>No matches in loaded results.</CommandEmpty>
      {groups.map(group => group.items.length > 0 && <CommandGroup key={group.heading} heading={group.heading}>
        {group.items.map(item => <CommandItem key={item.path} value={`${item.label} ${group.kind} ${item.path}`} onSelect={() => go(item.path)}>{item.label}</CommandItem>)}
      </CommandGroup>)}
    </CommandList>
    {(clips.isLoading || scans.isLoading) && <p role="status" className="px-4 py-2 text-sm text-muted-foreground">Loading workspace items…</p>}
    {(clips.isError || scans.isError) && <div className="grid gap-2 px-4 py-2">
      <ReadNotice query={clips} what="clip search results" />
      <ReadNotice query={scans} what="recording search results" />
    </div>}
    {(scans.hasNextPage || clips.hasNextPage) && <div className="flex flex-wrap gap-2 border-t border-line p-3">
      {scans.hasNextPage && <Button size="sm" variant="outline" disabled={scans.isFetching} onClick={() => void scans.fetchNextPage()}>Load more recordings</Button>}
      {clips.hasNextPage && <Button size="sm" variant="outline" disabled={clips.isFetching} onClick={() => void clips.fetchNextPage()}>Load more clips</Button>}
    </div>}
  </CommandDialog>
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const recent = useQuery(recentScansQuery)
  const badges = useWorkBadges()
  const [searching, setSearching] = useState(false)
  const { navigation, edges, scroll } = useWorkspaceRail(pathname)
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearching(open => !open)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])
  const [section, detail] = pathname.split('/').slice(1)
  // Clip job detail lives under /runs but belongs to the Clip jobs page; layouts are designed from Settings.
  const parents: Record<string, string> = { runs: 'jobs', layouts: 'settings' }
  const current = destinations.find(item => item.path === '/' + (parents[section] ?? section))
  const detailTitle = detail ? ({ recordings: 'Recording', clips: 'Clip', runs: 'Clip job', streamers: 'Streamer', layouts: 'Layout' } as Record<string,string>)[section] : undefined
  const childTitle = detailTitle ?? (section === 'layouts' ? 'Layouts' : undefined)
  const title = childTitle ?? current?.label
  const recentRecordings = (recent.data ?? []).map(recording => ({ ...recording, title: recordingTitle(recording) }))
  function destinationLink(item: Destination) {
    const badge = badges.get(item.path)
    return <Link key={item.path} to={item.path} aria-current={item.path === current?.path ? 'page' : undefined}
      aria-label={item.label} aria-description={badge?.description}>
      <Icon path={item.symbol} />{item.label}
      {badge && <span className="workspace-nav-count" title={badge.description} aria-hidden="true">{badge.text}</span>}
    </Link>
  }
  return <div className="workspace-shell"><aside className="workspace-sidebar">
    <Link className="workspace-brand" to="/"><span className="brand-mark" aria-hidden="true" />ClipFarm</Link>
    <div className="workspace-nav-rail">
    <button className="workspace-nav-scroll" type="button" aria-label="Scroll navigation left"
      aria-controls="workspace-navigation" disabled={!edges.left} onClick={() => scroll(-1)}><ChevronLeft aria-hidden="true" /></button>
    <nav ref={navigation} id="workspace-navigation" aria-label="Workspace">
      <div className="workspace-nav-body">
        {destinationLink(dashboardDestination)}
        {destinationGroups.map(group => <div className="workspace-nav-group" role="group" aria-label={group.title} key={group.title}>
          <h2>{group.title}</h2>{group.items.map(destinationLink)}
        </div>)}
        {(recentRecordings.length > 0 || recent.isError) && <div className="workspace-nav-group workspace-recent" role="group" aria-label="Recent recordings">
          <h2>Recent recordings</h2>
          <ReadNotice query={recent} what="recent recordings" />
          {recentRecordings.map(recording => <Link key={recording.id} to={recordingLink(recording.id)} title={recording.title}>
            <Icon path={recordingsDestination.symbol} /><span className="workspace-recent-name">
              <span>{recording.title}</span>
              {recentRecordings.some(other => other.id !== recording.id && other.title === recording.title) &&
                <time dateTime={recording.created_at}>{dateLabel(recording.created_at)}</time>}
            </span>
          </Link>)}
        </div>}
      </div>
      <div className="workspace-nav-settings">{destinationLink(settingsDestination)}</div>
    </nav>
    <button className="workspace-nav-scroll" type="button" aria-label="Scroll navigation right"
      aria-controls="workspace-navigation" disabled={!edges.right} onClick={() => scroll(1)}><ChevronRight aria-hidden="true" /></button>
    </div>
  </aside><div className="workspace-content"><header className="workspace-bar"><div>Workspace <span>/</span> {current && childTitle && <><Link to={current.path}>{current.label}</Link> <span>/</span> </>}<b>{title ?? 'Unavailable'}</b></div>
    <button type="button" className="workspace-header-search" onClick={() => setSearching(true)}
      aria-label="Search workspace" aria-haspopup="dialog">
      <Icon path="M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0" />
      <span>Search workspace</span><kbd>{keyboardShortcut}</kbd>
    </button>
  </header>{children}</div><SectionErrorBoundary what="workspace search"><WorkspaceSearch open={searching} setOpen={setSearching} /></SectionErrorBoundary></div>
}
