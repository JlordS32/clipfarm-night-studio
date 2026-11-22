import { useRef } from 'react'
import { useEntrance } from './shared/motion'
import { WorkspaceShell } from './features/workspace'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router'
import { ClipLibrary, ClipPlayback } from './features/clips'
import { RunDetailPage } from './features/runs'
import { RecordingPage, RecordingsListPage } from './features/recordings'
import { Dashboard } from './pages/dashboard'
import { ProcessBanner } from './features/processes'
import { SettingsPage } from './features/settings'
import { EventToasts } from './features/activity'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
function Workspace() {
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEntrance(main, 'page', pathname)
  return (
    <WorkspaceShell>
      <ProcessBanner />
      <EventToasts />
      <main ref={main} className="workspace-main" key={pathname}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="recordings" element={<RecordingsListPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="clips" element={<><h1 className="text-3xl font-medium tracking-tight">Clips</h1><ClipLibrary /></>} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<p>This page is unavailable. <Link className="text-ink underline" to="/">Back to Find moments</Link>.</p>} />
        </Routes>
      </main>
    </WorkspaceShell>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><TooltipProvider><Workspace /></TooltipProvider></BrowserRouter>
      <Toaster position="bottom-right" visibleToasts={4} closeButton />
    </QueryClientProvider>
  )
}
