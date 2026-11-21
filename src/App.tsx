import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { ClipLibrary, ClipPlayback, ReviewQueue } from './features/clips'
import { AccountPanel, ActiveRunsOverview, ActivityPanel, RunDetailPage, RunsPage } from './features/runs'
import { RecordingPage, RecordingsPage } from './features/recordings'
import { CaptureOverview, SourceMonitor, SourcesPage } from './features/sources'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const workspaceLinks = [
  { path: '/', label: 'Overview' },
  { path: '/clips', label: 'Clips' },
  { path: '/runs', label: 'Runs' },
  { path: '/recordings', label: 'Recordings' },
  { path: '/sources', label: 'Sources' },
]

function Overview() {
  return <>
    <ReviewQueue />
    <section className="mt-2 grid divide-y divide-zinc-800/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0" aria-label="Production status">
      <CaptureOverview /><AccountPanel compact /><ActiveRunsOverview />
    </section>
    <div className="grid gap-x-6 lg:grid-cols-[minmax(0,3fr)_minmax(15rem,1fr)]">
      <ClipLibrary />
      <aside className="mt-7 space-y-4" aria-label="Workspace activity"><ActivityPanel compact /><SourceMonitor /></aside>
    </div>
  </>
}

function Workspace() {
  const { pathname } = useLocation()
  return (
    <>
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-7 px-4 sm:px-8">
          <Link className="inline-flex min-h-14 items-center gap-3 font-semibold" to="/">
            <span className="brand-mark" aria-hidden="true" />
            ClipFarm <span className="border-l border-line pl-3 text-sm font-normal text-muted">Night Studio</span>
          </Link>
          <nav aria-label="Workspace" className="flex flex-wrap gap-x-4 sm:gap-x-5">
            {workspaceLinks.map(({ path, label }) => <NavLink end={path === '/'} key={path} to={path} className="inline-flex min-h-12 items-center border-b-2 border-transparent text-sm text-muted aria-[current=page]:border-line-hover aria-[current=page]:text-ink">{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8" key={pathname}>
        <Routes>
          <Route index element={<Overview />} />
          <Route path="clips" element={<><h1 className="text-3xl font-semibold tracking-tight">Clips</h1><ClipLibrary /></>} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="runs" element={<RunsPage />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="recordings" element={<RecordingsPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="sources" element={<SourcesPage />} />
          <Route path="*" element={<p>This page is unavailable. <Link className="text-ink underline" to="/">Return to overview</Link>.</p>} />
        </Routes>
      </main>
    </>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><Workspace /></BrowserRouter>
    </QueryClientProvider>
  )
}
