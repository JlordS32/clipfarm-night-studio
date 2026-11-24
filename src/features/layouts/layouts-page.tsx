import { useQuery } from '@tanstack/react-query'
import { Loading, Skeleton } from '../../shared/skeleton'
import { Link } from 'react-router'
import { QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { Button } from '@/components/ui/button'
import { canvasHeight, canvasWidth, layoutsQuery, type LayoutSpec } from './api'

const thumbnailHeight = 120
const sourceNames = { gameplay: 'Gameplay', webcam: 'Webcam', region: 'Part of the stream' }

// A small diagram of the layout: each panel as a block, the band as a stripe, the caption line as a rule.
function LayoutThumbnail({ spec }: { spec: LayoutSpec }) {
  const scale = thumbnailHeight / canvasHeight
  return <div className="layout-thumbnail" style={{ width: canvasWidth * scale, height: thumbnailHeight }} aria-hidden="true">
    {spec.panels.map((panel, index) => <span key={index} data-source={panel.source}
      style={{ left: panel.frame.x * scale, top: panel.frame.y * scale, width: panel.frame.width * scale, height: panel.frame.height * scale }} />)}
    {spec.band && <span className="layout-thumbnail-band" style={{ top: spec.band.y * scale, height: spec.band.height * scale, background: spec.band.color }} />}
    <span className="layout-thumbnail-captions" style={{ top: spec.captions.centre_y * scale }} />
  </div>
}

export function LayoutsPage() {
  const query = useQuery(layoutsQuery)
  const layouts = query.data ?? []
  return (
    <section className="grid gap-5">
      <Link className="text-sm text-muted-foreground hover:text-ink" to="/settings/clips">← Clip settings</Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Layouts</h1>
          <p className="mt-1 text-muted-foreground">Design your own arrangements of camera, gameplay and parts of the stream. Choose them as the workspace default or per recording.</p>
        </div>
        <Button asChild><Link to="/layouts/new">New layout</Link></Button>
      </div>
      {query.isPending && <Loading label="Loading layouts…">
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map(index => <li key={index} className="layout-card">
            <div className="shrink-0" style={{ height: thumbnailHeight }}><Skeleton className="h-full aspect-[9/16]" /></div>
            <div className="grid flex-1 gap-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
          </li>)}
        </ul>
      </Loading>}
      <QueryError query={query} what="layouts" />
      {query.isSuccess && layouts.length === 0 && <p className="rounded-lg border border-dashed border-line p-5 text-muted-foreground">
        No custom layouts yet. Start from one of the built-in arrangements and move things where you want them.
      </p>}
      {layouts.length > 0 && <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Custom layouts">
        {layouts.map((layout) => <li key={layout.id}>
          <Link className="layout-card" to={`/layouts/${encodeURIComponent(layout.id)}`}>
            <LayoutThumbnail spec={layout.spec} />
            <span className="grid min-w-0 gap-1">
              <strong className="font-medium wrap-anywhere">{layout.name}</strong>
              <span className="text-sm text-muted-foreground">{layout.spec.panels.map((panel) => sourceNames[panel.source]).join(' · ')}</span>
              <span className="text-xs text-muted-foreground">Edited {dateLabel(layout.updated_at)}</span>
            </span>
          </Link>
        </li>)}
      </ul>}
    </section>
  )
}
