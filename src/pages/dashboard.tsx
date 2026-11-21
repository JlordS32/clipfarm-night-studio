import { ActivityFeed } from '../features/activity'
import { RecentClips } from '../features/clips'
import { RecentRecordings, ScanForm } from '../features/recordings'

export function Dashboard() {
  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Find moments</h1>
        <p className="mt-1 text-muted">Paste a recording, pick the moments you like, and get clips to review.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)] lg:items-start">
        <div className="grid gap-6">
          <ScanForm />
          <RecentRecordings />
          <RecentClips />
        </div>
        <aside className="lg:sticky lg:top-4"><ActivityFeed /></aside>
      </div>
    </section>
  )
}
