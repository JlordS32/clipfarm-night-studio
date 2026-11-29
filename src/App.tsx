import { lazy, Suspense, useEffect, useRef, type ComponentType } from 'react'
import { useEntrance } from './shared/motion'
import { WorkspaceShell } from './features/workspace'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient, reportUnexpectedError } from './shared/query-client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useMatch } from 'react-router'
import { AccountBanner } from './features/runs'
import { PublishingBanner } from './features/publishing'
import { BackendBanner, ProcessBanner, useBackendStatus } from './features/processes'
import { BackendUnavailableContext } from './shared/backend-status'
import { WorkspaceNotice } from './shared/feedback'
import { PageErrorBoundary, SectionErrorBoundary } from './shared/error-boundary'
import { Button } from '@/components/ui/button'
import { EventToasts } from './features/activity'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useChangeStream } from './shared/change-stream'
import { shouldPreloadPages } from './shared/stale-build'

const queryClient = createQueryClient()

// Each page loads with its route, so the first screen does not download every feature. Once a page's code has
// arrived it renders without suspending, so a navigation never shows the previous page while code loads.
type PageModule = Record<string, unknown>
const pageLoaders = {
  dashboard: () => import('./pages/dashboard'),
  analytics: () => import('./features/analytics/pages'),
  recordings: () => import('./features/recordings/pages'),
  clips: () => import('./features/clips/pages'),
  runs: () => import('./features/runs/pages'),
  activity: () => import('./features/activity/pages'),
  streamers: () => import('./features/streamers/pages'),
  automations: () => import('./features/automations/pages'),
  settings: () => import('./features/settings/pages'),
  layouts: () => import('./features/layouts/pages'),
  publishing: () => import('./features/publishing/pages'),
  storage: () => import('./features/storage/pages'),
} satisfies Record<string, () => Promise<PageModule>>
const loadedPages = new Map<keyof typeof pageLoaders, PageModule>()

function preloadPages(group: keyof typeof pageLoaders) {
  return pageLoaders[group]().then((module) => {
    loadedPages.set(group, module)
    return module
  })
}

function routePage(group: keyof typeof pageLoaders, name: string) {
  const page = (module: PageModule) => ({ default: module[name] as ComponentType })
  return lazy(() => {
    const loaded = loadedPages.get(group)
    // A thenable that resolves synchronously lets React render a loaded page without suspending.
    if (loaded) return { then: (resolve: (value: { default: ComponentType }) => void) => resolve(page(loaded)) } as Promise<{ default: ComponentType }>
    return preloadPages(group).then(page)
  })
}

const Dashboard = routePage('dashboard', 'Dashboard')
const AnalyticsPage = routePage('analytics', 'AnalyticsPage')
const RecordingsListPage = routePage('recordings', 'RecordingsListPage')
const RecordingPage = routePage('recordings', 'RecordingPage')
const ClipsPage = routePage('clips', 'ClipsPage')
const GalleryPage = routePage('clips', 'GalleryPage')
const ClipPlayback = routePage('clips', 'ClipPlayback')
const JobsPage = routePage('runs', 'JobsPage')
const RunDetailPage = routePage('runs', 'RunDetailPage')
const ActivityPage = routePage('activity', 'ActivityPage')
const StreamersPage = routePage('streamers', 'StreamersPage')
const StreamerPage = routePage('streamers', 'StreamerPage')
const AutomationsPage = routePage('automations', 'AutomationsPage')
const SettingsPage = routePage('settings', 'SettingsPage')
const LayoutsPage = routePage('layouts', 'LayoutsPage')
const LayoutEditorPage = routePage('layouts', 'LayoutEditorPage')
const OAuthCallbackPage = routePage('publishing', 'OAuthCallbackPage')
const ArchivePage = routePage('storage', 'ArchivePage')
const PublicationsPage = routePage('publishing', 'PublicationsPage')
const pageLoading = <p role="status" className="text-sm text-muted-foreground">Loading…</p>
// The review queue used to live at /clips; old links keep their filters.
function ToReview() {
  const { search } = useLocation()
  return <Navigate to={{ pathname: '/review', search }} replace />
}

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
      <SectionErrorBoundary what="connection status"><BackendBanner {...backend} /></SectionErrorBoundary>
      {!backend.offline && <>
          <SectionErrorBoundary what="processing status"><ProcessBanner /></SectionErrorBoundary>
          <SectionErrorBoundary what="AI editor status"><AccountBanner /></SectionErrorBoundary>
          <SectionErrorBoundary what="publishing status"><PublishingBanner /></SectionErrorBoundary>
          {updatesDelayed && <WorkspaceNotice tone="quiet" title="Live updates interrupted. Reconnecting…" />}
        </>}
      <SectionErrorBoundary what="activity notifications"><EventToasts /></SectionErrorBoundary>
      <main ref={main} className="workspace-main" data-layout={pathname === '/review' ? 'clips' : pathname === '/gallery' ? 'gallery' : undefined} key={pageKey}>
        <PageErrorBoundary key={pageKey}>
        <Suspense fallback={pageLoading}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="dashboard" element={<AnalyticsPage />} />
          <Route path="recordings" element={<RecordingsListPage />} />
          <Route path="recordings/:scanId" element={<RecordingPage />} />
          <Route path="review" element={<ClipsPage />} />
          <Route path="clips" element={<ToReview />} />
          <Route path="gallery" element={<GalleryPage />} />
          <Route path="clips/:runId" element={<ClipPlayback />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="runs" element={<Navigate to="/jobs" replace />} />
          <Route path="activity" element={<ActivityPage />} />
          <Route path="streamers" element={<StreamersPage />} />
          <Route path="streamers/:profileId" element={<StreamerPage />} />
          <Route path="automations" element={<AutomationsPage />} />
          <Route path="runs/:runId" element={<RunDetailPage />} />
          <Route path="settings/*" element={<SettingsPage />} />
          <Route path="layouts" element={<LayoutsPage />} />
          <Route path="layouts/new" element={<LayoutEditorPage />} />
          <Route path="layouts/:layoutId" element={<LayoutEditorPage />} />
          <Route path="oauth/:provider/callback" element={<OAuthCallbackPage />} />
          <Route path="archive" element={<ArchivePage />} />
          <Route path="publishing" element={<PublicationsPage />} />
          <Route path="*" element={<section className="grid max-w-xl gap-3">
            <h1 className="text-3xl font-medium">Page not found</h1>
            <p className="text-muted-foreground">There is no page at this address. It may have moved, or the link is incomplete.</p>
            <Button asChild className="justify-self-start"><Link to="/">Back to Find moments</Link></Button>
          </section>} />
        </Routes>
        </Suspense>
        </PageErrorBoundary>
      </main>
    </WorkspaceShell>
    </BackendUnavailableContext.Provider>
  )
}

export default function App() {
  // The rest of the workspace's code downloads while the browser is idle after the first screen.
  useEffect(() => {
    if (!shouldPreloadPages((navigator as Navigator & { connection?: { saveData?: boolean } }).connection)) return
    // A failed background download is retried when the page is opened, so it is not an error worth showing.
    const preloadAll = () => { for (const group of Object.keys(pageLoaders) as (keyof typeof pageLoaders)[]) preloadPages(group).catch(() => undefined) }
    if ('requestIdleCallback' in window) {
      const handle = window.requestIdleCallback(preloadAll, { timeout: 3000 })
      return () => window.cancelIdleCallback(handle)
    }
    const timer = setTimeout(preloadAll, 1500)
    return () => clearTimeout(timer)
  }, [])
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
