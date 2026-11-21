import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { ClipLibrary, ClipPlayback, ReviewQueue } from './features/clips'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const workspaceLinks = [{ path: '/', label: 'Overview' }, { path: '/clips', label: 'Clips' }]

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
          <nav aria-label="Workspace" className="flex gap-5">
            {workspaceLinks.map(({ path, label }) => <NavLink end={path === '/'} key={path} to={path} className="inline-flex min-h-12 items-center border-b-2 border-transparent text-sm text-muted aria-[current=page]:border-violet aria-[current=page]:text-ink">{label}</NavLink>)}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8" key={pathname}>
        <Routes>
          <Route index element={<><ReviewQueue /><ClipLibrary /></>} />
          <Route path="clips" element={<><h1 className="text-3xl font-semibold tracking-tight">Clips</h1><ClipLibrary /></>} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="*" element={<p>This page is unavailable. <Link className="text-violet underline" to="/">Return to overview</Link>.</p>} />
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
