import { ActivityFeed } from '../features/activity'
import { RecentClips } from '../features/clips'
import { RecentRecordings, ScanForm } from '../features/recordings'

export function Dashboard() {
  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-medium tracking-tight">Find moments</h1>
        <p className="mt-1 text-muted-foreground">Paste a recording, pick the moments you like, and get clips to review.</p>
      </div>
      <ScanForm />
      <div className="carbon-overview">
        <RecentRecordings />
        <RecentClips />
        <ActivityFeed />
      </div>
    </section>
  )
}
