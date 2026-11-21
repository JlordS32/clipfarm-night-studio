import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { ClipLibrary, ClipPlayback } from './features/clips'
import { RunDetailPage } from './features/runs'
import { RecordingPage, RecordingsPage } from './features/recordings'
import { ProcessBanner } from './features/processes'
import { SettingsPage } from './features/settings'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
// The core loop only: find moments in a recording, then review the clips made from picks.
const workspaceLinks = [
  { path: '/', label: 'Find moments' },
  { path: '/clips', label: 'Clips' },
  { path: '/settings', label: 'Settings' },
]

function Workspace() {
  const { pathname } = useLocation()
  const inRecordings = pathname === '/' || pathname.startsWith('/recordings')
  return (
    <>
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-7 px-4 sm:px-8">
          <Link className="inline-flex min-h-14 items-center gap-3 font-semibold" to="/">
            <span className="brand-mark" aria-hidden="true" />
            ClipFarm
          </Link>
          <nav aria-label="Workspace" className="flex gap-x-5">
            {workspaceLinks.map(({ path, label }) => <NavLink
              end key={path} to={path}
              aria-current={path === '/' && inRecordings ? 'page' : undefined}
              className="inline-flex min-h-12 items-center border-b-2 border-transparent text-sm text-muted aria-[current=page]:border-line-hover aria-[current=page]:text-ink"
            >{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <ProcessBanner />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8" key={pathname}>
        <Routes>
          <Route index element={<RecordingsPage />} />
          <Route path="recordings" element={<RecordingsPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="clips" element={<><h1 className="text-3xl font-semibold tracking-tight">Clips</h1><ClipLibrary /></>} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<p>This page is unavailable. <Link className="text-ink underline" to="/">Back to Find moments</Link>.</p>} />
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
