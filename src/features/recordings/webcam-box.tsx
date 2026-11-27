import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CommandError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { artifactUrl } from '../../shared/artifact-url'
import { setWebcamBox, type ScanDetail, type WebcamBox } from './api'
import { adjustWebcamBox, clamp, drawWebcamBox, smallestWebcamSide, type Corner, type Point } from './webcam-box-geometry'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const percent = (value: number) => `${value * 100}%`
const corners = [
  { name: 'top left', x: -1, y: -1, cursor: 'cursor-nwse-resize' },
  { name: 'top right', x: 1, y: -1, cursor: 'cursor-nesw-resize' },
  { name: 'bottom left', x: -1, y: 1, cursor: 'cursor-nesw-resize' },
  { name: 'bottom right', x: 1, y: 1, cursor: 'cursor-nwse-resize' },
] as const
const keyboardStep = 0.01
const centeredBox: WebcamBox = { x: 0.35, y: 0.35, width: 0.3, height: 0.3 }
const arrows = new Map<string, Point>([
  ['ArrowLeft', { x: -keyboardStep, y: 0 }],
  ['ArrowRight', { x: keyboardStep, y: 0 }],
  ['ArrowUp', { x: 0, y: -keyboardStep }],
  ['ArrowDown', { x: 0, y: keyboardStep }],
])

type Gesture = {
  pointerId: number
  from: Point
  original: WebcamBox | null
  adjustment: { box: WebcamBox; corner?: Corner } | null
}

function cornerAt(target: Element): Corner | undefined {
  const name = target.closest('[data-webcam-corner]')?.getAttribute('data-webcam-corner')
  return corners.find(corner => corner.name === name)
}

const originText = {
  owner: 'Set by you. Every clip of this recording uses it.',
  detected: 'Found automatically. Every clip of this recording uses it.',
}

export function WebcamBoxPanel({ scan, embedded = false }: { scan: ScanDetail; embedded?: boolean }) {
  const [drawing, setDrawing] = useState(false)
  const cache = useQueryClient()
  const notify = useToast()
  const save = useMutation({
    mutationFn: (box: WebcamBox | null) => setWebcamBox(scan.id, box),
    onSuccess: (_, box) => {
      notify({ text: box ? 'Webcam box saved' : 'Webcam box cleared' })
      setDrawing(false)
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void cache.invalidateQueries({ queryKey: ['clips'] })
    },
  })
  const preview = scan.webcam_preview_artifact_id

  return (
    <section className={`${embedded ? 'border-t border-line pt-4' : 'panel'} flex flex-wrap items-center justify-between gap-3`} aria-label="Webcam box">
      <div className="grid gap-1">
        {embedded ? <h3 className="text-sm text-muted-foreground">Webcam</h3> : <h2 className="font-medium">Webcam</h2>}
        <p className={`text-sm ${embedded ? '' : 'text-muted-foreground'}`}>
          {scan.webcam_box_origin ? originText[scan.webcam_box_origin]
            : preview ? 'Not found yet. Clips use the blurred layout until the webcam box is found or you draw it.'
            : 'Found from the first clip. Create a clip, then draw the box yourself if it is not found.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {scan.webcam_box_origin === 'owner' && <Button variant="outline" type="button" disabled={save.isPending} onClick={() => save.mutate(null)}>Clear</Button>}
        {preview && <Button variant="outline" type="button" onClick={() => { save.reset(); setDrawing(true) }}>
          {scan.webcam_box ? 'Adjust webcam box' : 'Draw webcam box'}
        </Button>}
      </div>
      {!drawing && <CommandError error={save.error} />}
      {preview && <Dialog open={drawing} onOpenChange={(open) => { if (!save.isPending) setDrawing(open) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-3xl" showCloseButton={!save.isPending}>
          <DialogHeader>
            <DialogTitle className="font-medium">Draw the webcam box</DialogTitle>
            <DialogDescription>Drag over the streamer's camera. Move the slider to a frame where it is easy to see. Every clip of this recording uses this box.</DialogDescription>
          </DialogHeader>
          <WebcamBoxDrawer source={artifactUrl(preview)} initial={scan.webcam_box ?? null} pending={save.isPending}
            onSave={(box) => save.mutate(box)} onCancel={() => setDrawing(false)} />
          <CommandError error={save.error} />
        </DialogContent>
      </Dialog>}
    </section>
  )
}

// Draw or adjust a webcam box over a video: a recording's newest clip source, or one clip's own source.
export function WebcamBoxDrawer({ source, initial, pending, onSave, onCancel, saveLabel = 'Save webcam box' }: {
  source: string; initial: WebcamBox | null; pending: boolean;
  onSave: (box: WebcamBox) => void; onCancel: () => void; saveLabel?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const keyboardHelp = useId()
  const [box, setBox] = useState<WebcamBox | null>(initial)
  const [aspect, setAspect] = useState('16 / 9')
  const [duration, setDuration] = useState(0)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const [time, setTime] = useState(0)
  const usable = duration > 0 && !previewFailed && box !== null && box.width >= smallestWebcamSide && box.height >= smallestWebcamSide

  function point(event: PointerEvent<HTMLDivElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - area.left) / area.width, y: (event.clientY - area.top) / area.height }
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (pending || gesture.current || event.button !== 0 || !(event.target instanceof Element)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = {
      pointerId: event.pointerId,
      from: point(event),
      original: box,
      adjustment: box && event.target.closest('[data-webcam-selection]') ? { box, corner: cornerAt(event.target) } : null,
    }
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current
    if (pending || current?.pointerId !== event.pointerId) return
    const to = point(event)
    const delta = { x: to.x - current.from.x, y: to.y - current.from.y }
    const { adjustment } = current
    if (adjustment) setBox(adjustWebcamBox(adjustment.box, delta, adjustment.corner))
    else if (delta.x || delta.y) setBox(drawWebcamBox(current.from, { x: clamp(to.x), y: clamp(to.y) }))
    else setBox(current.original)
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return
    drag(event)
    gesture.current = null
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return
    setBox(gesture.current.original)
    gesture.current = null
  }

  function nudge(event: KeyboardEvent<HTMLDivElement>) {
    if (pending || gesture.current || !(event.target instanceof Element)) return
    if (!box && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      setBox(centeredBox)
      return
    }
    const delta = arrows.get(event.key)
    if (!box || !delta || (event.target !== event.currentTarget && !event.target.closest('[data-webcam-selection]'))) return
    event.preventDefault()
    const corner = cornerAt(event.target)
    setBox(current => current && adjustWebcamBox(current, delta, corner))
  }

  function seek(seconds: number) {
    setTime(seconds)
    if (video.current) video.current.currentTime = seconds
  }

  return (
    <div className="grid gap-3">
      <div className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg bg-black outline-none ring-1 ring-line focus-visible:ring-2 focus-visible:ring-primary"
        style={{ aspectRatio: aspect }} onPointerDown={start} onPointerMove={drag} onPointerUp={finish}
        onPointerCancel={cancel} onLostPointerCapture={cancel} onKeyDown={nudge}
        role="application" aria-label="Webcam box drawing area" aria-describedby={keyboardHelp} tabIndex={pending || box ? -1 : 0}>
        <video key={previewAttempt} ref={video} className="pointer-events-none size-full" src={source} muted playsInline preload="auto"
          onError={() => { setPreviewFailed(true); setDuration(0) }}
          onLoadedMetadata={(event) => {
            const element = event.currentTarget
            if (element.videoWidth && element.videoHeight) setAspect(`${element.videoWidth} / ${element.videoHeight}`)
            setDuration(element.duration)
            seek(Math.min(1, element.duration / 2))
          }} />
        {box && <div className="absolute cursor-move border-2 border-primary bg-primary/15 outline-none focus-visible:ring-2 focus-visible:ring-white"
          data-webcam-selection role="group" aria-label="Webcam selection" tabIndex={pending ? -1 : 0}
          style={{ left: percent(box.x), top: percent(box.y), width: percent(box.width), height: percent(box.height) }}>
          {corners.map(corner => <button key={corner.name} type="button" aria-label={`Resize ${corner.name}`}
            data-webcam-corner={corner.name} disabled={pending}
            className={`absolute grid h-[min(1.5rem,60%)] w-[min(1.5rem,60%)] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-white ${corner.cursor}`}
            style={{ left: percent((corner.x + 1) / 2), top: percent((corner.y + 1) / 2) }}>
            <span className="pointer-events-none size-2.5 rounded-xs border border-background bg-primary" aria-hidden="true" />
          </button>)}
        </div>}
      </div>
      {previewFailed && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
        <p>Couldn't load the webcam preview.</p>
        <Button size="sm" variant="outline" type="button" onClick={() => {
          setPreviewFailed(false)
          setPreviewAttempt(attempt => attempt + 1)
        }}>Retry preview</Button>
      </div>}
      {!previewFailed && duration === 0 && <p role="status" className="text-sm text-muted-foreground">Loading webcam preview…</p>}
      <span id={keyboardHelp} className="sr-only">Press Enter to start with a centered box. Use the arrow keys to move the box or adjust a focused corner.</span>
      {duration > 0 && <Slider min={0} max={duration} step={0.1} value={[time]} thumbLabels={['Frame']}
        onValueChange={([seconds]) => { if (seconds !== undefined) seek(seconds) }} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Drag the box to move it or a corner to resize it.</p>
        <div className="flex gap-2">
          <Button variant="outline" type="button" disabled={pending} onClick={onCancel}>Cancel</Button>
          <Button type="button" disabled={pending || !usable} onClick={() => { if (box) onSave(box) }}>{pending ? 'Saving…' : saveLabel}</Button>
        </div>
      </div>
    </div>
  )
}
