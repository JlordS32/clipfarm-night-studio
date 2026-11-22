import './carbon.css'
import { useEntrance } from '../../shared/motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, NavLink, useLocation } from 'react-router'
import { recentScansQuery, recordingTitle, scanPages } from '../recordings'
import { clipPages, clipLink, clipTitle } from '../clips'
import { destinations, keyboardShortcut, quickAccessLimit } from './navigation'

function Icon({ path }: { path: string }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
}

const recordingLink = (id: string) => '/recordings/' + encodeURIComponent(id)

function WorkspaceSearch({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEntrance(ref, 'search')
  const [term, setTerm] = useState('')
  const scans = useInfiniteQuery(scanPages)
  const clips = useInfiniteQuery(clipPages)
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    searchInput.current?.focus()
  }, [])
  const records = scans.data?.pages.flat() ?? []
  const cuts = clips.data?.pages.flat() ?? []
  const entries = [
    ...destinations.map(item => ({ ...item, kind: 'Page' })),
    ...records.map(r => ({ path: recordingLink(r.id), label: recordingTitle(r), kind: 'Recording' })),
    ...cuts.map(c => ({ path: clipLink(c), label: clipTitle(c), kind: 'Clip' })),
  ]
  const results = [...new Map(entries.map(e => [e.path, e])).values()].filter(e =>
    (e.label + ' ' + e.kind).toLowerCase().includes(term.trim().toLowerCase()))
  return <dialog className="workspace-search panel" ref={ref} aria-labelledby="search-title" onCancel={close}
    onKeyDown={event => {
      const links = Array.from(event.currentTarget.querySelectorAll('a'))
      const index = links.indexOf(document.activeElement as HTMLAnchorElement)
      if (links.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault()
        const next = event.key === 'ArrowDown' ? index + 1 : index < 1 ? links.length - 1 : index - 1
        links[next % links.length].focus()
      } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) links[0]?.click()
    }}>
    <div className="flex items-center justify-between"><h2 id="search-title">Search workspace</h2><button type="button" onClick={close} aria-label="Close search">Esc</button></div>
    <input ref={searchInput} aria-label="Search pages, recordings and clips" className="field" type="search" placeholder="Find a page, recording or clip…" value={term} onChange={e => setTerm(e.target.value)} />
    <div className="search-results">{results.map(e => <Link key={e.path} to={e.path} onClick={close}>{e.label}<small>{e.kind}</small></Link>)}
      {!results.length && <p>No matches in loaded results.</p>}</div>
    {(clips.isLoading || scans.isLoading) && <p role="status">Loading workspace items…</p>}
    {(clips.isError || scans.isError) && <p role="alert">Some workspace items could not be loaded.</p>}
    <div className="flex flex-wrap gap-2">{scans.hasNextPage && <button className="action" disabled={scans.isFetching} onClick={() => void scans.fetchNextPage()}>Load more recordings</button>}
      {clips.hasNextPage && <button className="action" disabled={clips.isFetching} onClick={() => void clips.fetchNextPage()}>Load more clips</button>}</div>
  </dialog>
}

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const recent = useQuery(recentScansQuery)
  const [searching, setSearching] = useState(false)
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
  const current = destinations.find(item => item.path === '/' + section)
  const title = detail ? ({ recordings: 'Recording detail', clips: 'Clip review', runs: 'Processing run' } as Record<string,string>)[section] : current?.label
  return <div className="workspace-shell"><aside className="workspace-sidebar">
    <Link className="workspace-brand" to="/"><span className="brand-mark" aria-hidden="true" />ClipFarm</Link>
    <nav aria-label="Workspace">{destinations.map(item => <NavLink key={item.path} end={item.path === '/'} to={item.path}><Icon path={item.symbol} />{item.label}</NavLink>)}</nav>
    {!!recent.data?.length && <div className="workspace-shortcuts"><h2>Quick access</h2>{recent.data.slice(0, quickAccessLimit).map(r => <Link key={r.id} to={recordingLink(r.id)}><Icon path={destinations[1].symbol} /><span>{recordingTitle(r)}</span></Link>)}</div>}
    <small className="workspace-local">Local workspace</small>
  </aside><div className="workspace-content"><header className="workspace-bar"><div>Workspace <span>/</span> {current && detail && <><Link to={current.path}>{current.label}</Link> <span>/</span> </>}<b>{title ?? 'Unavailable'}</b></div>
    <button type="button" onClick={() => setSearching(true)} aria-label="Search workspace"><Icon path="M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0" /><span>Search workspace</span><kbd>{keyboardShortcut}</kbd></button>
  </header>{children}</div>{searching && <WorkspaceSearch close={() => setSearching(false)} />}</div>
}
