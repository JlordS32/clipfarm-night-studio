import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CommandError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { artifactUrl } from '../../shared/artifact-url'
import { setWebcamBox, type ScanDetail, type WebcamBox } from './api'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// Matches the backend's smallest accepted side, as a share of the frame.
const smallestSide = 0.03
const percent = (value: number) => `${value * 100}%`
const clamp = (value: number) => Math.min(1, Math.max(0, value))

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
      {preview && <Dialog open={drawing} onOpenChange={setDrawing}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-line-hover bg-popover sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-medium">Draw the webcam box</DialogTitle>
            <DialogDescription>Drag over the streamer's camera. Move the slider to a frame where it is easy to see. Every clip of this recording uses this box.</DialogDescription>
          </DialogHeader>
          <BoxDrawer source={artifactUrl(preview)} initial={scan.webcam_box ?? null} pending={save.isPending}
            onSave={(box) => save.mutate(box)} onCancel={() => setDrawing(false)} />
          <CommandError error={save.error} />
        </DialogContent>
      </Dialog>}
    </section>
  )
}

function BoxDrawer({ source, initial, pending, onSave, onCancel }: {
  source: string; initial: WebcamBox | null; pending: boolean;
  onSave: (box: WebcamBox) => void; onCancel: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null)
  const anchor = useRef<{ x: number; y: number } | null>(null)
  const [box, setBox] = useState<WebcamBox | null>(initial)
  const [aspect, setAspect] = useState('16 / 9')
  const [duration, setDuration] = useState(0)
  const [time, setTime] = useState(0)
  const usable = box !== null && box.width >= smallestSide && box.height >= smallestSide

  function point(event: PointerEvent<HTMLDivElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    return { x: clamp((event.clientX - area.left) / area.width), y: clamp((event.clientY - area.top) / area.height) }
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    anchor.current = point(event)
    setBox(null)
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const from = anchor.current
    if (!from) return
    const to = point(event)
    setBox({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) })
  }

  function seek(seconds: number) {
    setTime(seconds)
    if (video.current) video.current.currentTime = seconds
  }

  return (
    <div className="grid gap-3">
      <div className="relative w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-line bg-black"
        style={{ aspectRatio: aspect }} onPointerDown={start} onPointerMove={drag} onPointerUp={() => { anchor.current = null }}
        role="application" aria-label="Webcam box drawing area">
        <video ref={video} className="pointer-events-none size-full" src={source} muted playsInline preload="auto"
          onLoadedMetadata={(event) => {
            const element = event.currentTarget
            if (element.videoWidth && element.videoHeight) setAspect(`${element.videoWidth} / ${element.videoHeight}`)
            setDuration(element.duration)
            seek(Math.min(1, element.duration / 2))
          }} />
        {box && <div className="pointer-events-none absolute border-2 border-primary bg-primary/15"
          style={{ left: percent(box.x), top: percent(box.y), width: percent(box.width), height: percent(box.height) }} />}
      </div>
      {duration > 0 && <Slider min={0} max={duration} step={0.1} value={[time]} thumbLabels={['Frame']}
        onValueChange={([seconds]) => { if (seconds !== undefined) seek(seconds) }} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{box && !usable ? 'Too small. Drag over the whole camera.' : 'Include the camera border, not just the face.'}</p>
        <div className="flex gap-2">
          <Button variant="outline" type="button" disabled={pending} onClick={onCancel}>Cancel</Button>
          <Button type="button" disabled={pending || !usable} onClick={() => { if (box) onSave(box) }}>{pending ? 'Saving…' : 'Save webcam box'}</Button>
        </div>
      </div>
    </div>
  )
}
