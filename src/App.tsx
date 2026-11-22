import { useRef } from 'react'
import { useEntrance } from './shared/motion'
import { WorkspaceShell } from './features/workspace'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router'
import { ClipLibrary, ClipPlayback, ReviewPage } from './features/clips'
import { AccountBanner, JobsPage, RunDetailPage } from './features/runs'
import { RecordingPage, RecordingsListPage } from './features/recordings'
import { Dashboard } from './pages/dashboard'
import { BackendBanner, ProcessBanner } from './features/processes'
import { PageErrorBoundary } from './shared/error-boundary'
import { Button } from '@/components/ui/button'
import { SettingsPage } from './features/settings'
import { ActivityPage, EventToasts } from './features/activity'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useChangeStream } from './shared/change-stream'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
function Workspace() {
  useChangeStream()
  const { pathname } = useLocation()
  const main = useRef<HTMLElement>(null)
  useEntrance(main, 'page', pathname)
  return (
    <WorkspaceShell>
      <BackendBanner />
      <ProcessBanner />
      <AccountBanner />
      <EventToasts />
      <main ref={main} className="workspace-main" key={pathname}>
        <PageErrorBoundary key={pathname}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="recordings" element={<RecordingsListPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="clips" element={<><h1 className="text-3xl font-medium tracking-tight">Clips</h1><ClipLibrary /></>} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="runs" element={<Navigate to="/jobs" replace />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<section className="grid max-w-xl gap-3">
            <h1 className="text-3xl font-medium">Page not found</h1>
            <p className="text-muted-foreground">There is no page at this address. It may have moved, or the link is incomplete.</p>
            <Button asChild className="justify-self-start"><Link to="/">Back to Find moments</Link></Button>
          </section>} />
        </Routes>
        </PageErrorBoundary>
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
