import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { minimumRegionSide, type NormalizedRectangle } from './api'
import { Button } from '@/components/ui/button'

const percent = (value: number) => `${value * 100}%`
const clamp = (value: number) => Math.min(1, Math.max(0, value))

// Drag over the source frame to choose the part a region panel shows: the minimap, the chat, a second camera.
export function RegionPicker({ frameUrl, initial, onSave, onCancel }: {
  frameUrl: string; initial: NormalizedRectangle | null | undefined
  onSave: (region: NormalizedRectangle) => void; onCancel: () => void
}) {
  const anchor = useRef<{ x: number; y: number } | null>(null)
  const [region, setRegion] = useState<NormalizedRectangle | null>(initial ?? null)
  const [frameFailed, setFrameFailed] = useState(false)
  const usable = region !== null && region.width >= minimumRegionSide && region.height >= minimumRegionSide

  function point(event: PointerEvent<HTMLDivElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    return { x: clamp((event.clientX - area.left) / area.width), y: clamp((event.clientY - area.top) / area.height) }
  }

  return <div className="grid gap-3">
    <div className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-line bg-black"
      role="application" aria-label="Region drawing area"
      onPointerDown={(event) => {
        if (frameFailed) return
        event.currentTarget.setPointerCapture(event.pointerId); anchor.current = point(event); setRegion(null)
      }}
      onPointerMove={(event) => {
        const from = anchor.current
        if (!from) return
        const to = point(event)
        setRegion({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) })
      }}
      onPointerUp={() => { anchor.current = null }}>
      <img className="pointer-events-none block w-full" src={frameUrl} alt="Source frame" draggable={false}
        onLoad={() => setFrameFailed(false)} onError={() => setFrameFailed(true)} />
      {region && <div className="pointer-events-none absolute border-2 border-primary bg-primary/15"
        style={{ left: percent(region.x), top: percent(region.y), width: percent(region.width), height: percent(region.height) }} />}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      {frameFailed ? <p role="alert" className="text-sm">Couldn't load the source frame. Cancel to choose another frame.</p>
        : <p className="text-sm text-muted-foreground">{region && !usable ? 'Too small. Drag over more of the picture.' : 'Drag over the part of the stream this panel shows.'}</p>}
      <div className="flex gap-2">
        <Button variant="outline" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="button" disabled={frameFailed || !usable} onClick={() => { if (region) onSave(region) }}>Use this region</Button>
      </div>
    </div>
  </div>
}
