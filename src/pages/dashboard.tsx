import { ActivityFeed } from '../features/activity'
import { RecentClips } from '../features/clips'
import { RecentRecordings, ScanForm } from '../features/recordings'
import { ImportDialog } from '../features/runs'
import { QualityFigures } from '../features/quality'
import { SectionErrorBoundary } from '../shared/error-boundary'

export function Dashboard() {
  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-medium tracking-tight">Find moments</h1>
        <p className="mt-1 text-muted-foreground">Paste a recording, pick the moments you like, and get clips to review.</p>
      </div>
      <div className="grid gap-2">
        <SectionErrorBoundary what="the scan form"><ScanForm /></SectionErrorBoundary>
        <SectionErrorBoundary what="the clip import">
          <p className="text-sm text-muted-foreground">Already know the moment? <ImportDialog variant="link" className="h-auto p-0" /></p>
        </SectionErrorBoundary>
      </div>
      <SectionErrorBoundary what="the quality figures"><QualityFigures /></SectionErrorBoundary>
      <div className="carbon-overview">
        <SectionErrorBoundary what="recent recordings"><RecentRecordings /></SectionErrorBoundary>
        <SectionErrorBoundary what="recent clips"><RecentClips /></SectionErrorBoundary>
        <SectionErrorBoundary what="recent activity"><ActivityFeed /></SectionErrorBoundary>
      </div>
    </section>
  )
}
