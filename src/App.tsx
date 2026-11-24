import { useEffect, useRef } from 'react'
import { useEntrance } from './shared/motion'
import { WorkspaceShell } from './features/workspace'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient, reportUnexpectedError } from './shared/query-client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useMatch } from 'react-router'
import { ClipPlayback, ClipsPage, GalleryPage } from './features/clips'
import { AccountBanner, JobsPage, RunDetailPage } from './features/runs'
import { RecordingPage, RecordingsListPage } from './features/recordings'
import { AnalyticsPage } from './features/analytics'
import { Dashboard } from './pages/dashboard'
import { BackendBanner, ProcessBanner, useBackendStatus } from './features/processes'
import { BackendUnavailableContext } from './shared/backend-status'
import { WorkspaceNotice } from './shared/feedback'
import { PageErrorBoundary, SectionErrorBoundary } from './shared/error-boundary'
import { Button } from '@/components/ui/button'
import { SettingsPage } from './features/settings'
import { LayoutEditorPage, LayoutsPage } from './features/layouts'
import { StreamerPage, StreamersPage } from './features/streamers'
import { ActivityPage, EventToasts } from './features/activity'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useChangeStream } from './shared/change-stream'

const queryClient = createQueryClient()
function Workspace() {
  const updatesDelayed = useChangeStream()
  const backend = useBackendStatus()
  const { pathname } = useLocation()
  const pageKey = useMatch('/settings/*') ? '/settings' : pathname
  const main = useRef<HTMLElement>(null)
  useEntrance(main, 'page', pageKey)
  return (
    <BackendUnavailableContext.Provider value={backend.offline}>
    <WorkspaceShell>
      <SectionErrorBoundary what="backend status"><BackendBanner {...backend} /></SectionErrorBoundary>
      {!backend.offline && <>
          <SectionErrorBoundary what="worker status"><ProcessBanner /></SectionErrorBoundary>
          <SectionErrorBoundary what="editorial account status"><AccountBanner /></SectionErrorBoundary>
          {updatesDelayed && <WorkspaceNotice tone="quiet" title="Live updates interrupted. Reconnecting…" />}
        </>}
      <SectionErrorBoundary what="activity notifications"><EventToasts /></SectionErrorBoundary>
      <main ref={main} className="workspace-main" data-layout={pathname === '/clips' ? 'clips' : pathname === '/gallery' ? 'gallery' : undefined} key={pageKey}>
        <PageErrorBoundary key={pageKey}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="dashboard" element={<AnalyticsPage />} />
          <Route path="recordings" element={<RecordingsListPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="clips" element={<ClipsPage />} />
          <Route path="gallery" element={<GalleryPage />} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="review" element={<Navigate to="/clips?status=review" replace />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="runs" element={<Navigate to="/jobs" replace />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="streamers" element={<StreamersPage />} />
          <Route path="streamers/:profileId" element={<StreamerPage />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="settings/*" element={<SettingsPage />} />
          <Route path="layouts" element={<LayoutsPage />} />
          <Route path="layouts/new" element={<LayoutEditorPage />} />
          <Route path="layouts/:layoutId" element={<LayoutEditorPage />} />
          <Route path="*" element={<section className="grid max-w-xl gap-3">
            <h1 className="text-3xl font-medium">Page not found</h1>
            <p className="text-muted-foreground">There is no page at this address. It may have moved, or the link is incomplete.</p>
            <Button asChild className="justify-self-start"><Link to="/">Back to Find moments</Link></Button>
          </section>} />
        </Routes>
        </PageErrorBoundary>
      </main>
    </WorkspaceShell>
    </BackendUnavailableContext.Provider>
  )
}

export default function App() {
  useEffect(() => {
    const failed = (event: ErrorEvent) => { if (event.error) reportUnexpectedError(event.error) }
    const rejected = (event: PromiseRejectionEvent) => reportUnexpectedError(event.reason)
    window.addEventListener('error', failed)
    window.addEventListener('unhandledrejection', rejected)
    return () => {
      window.removeEventListener('error', failed)
      window.removeEventListener('unhandledrejection', rejected)
    }
  }, [])
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><TooltipProvider><PageErrorBoundary><Workspace /></PageErrorBoundary></TooltipProvider></BrowserRouter>
      <Toaster position="bottom-right" visibleToasts={4} closeButton />
    </QueryClientProvider>
  )
}
