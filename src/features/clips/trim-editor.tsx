import { useRef } from 'react'
import type { MediaPlayerInstance } from '@vidstack/react'
import { VideoPlayer } from '../../shared/media-player'
import { artifactUrl } from './api'
import { Slider } from '@/components/ui/slider'

export type Range = [number, number]

const stepMs = 100
const minimumLengthMs = 1000
const millisecondsPerSecond = 1000

// Source-window time as m:ss.s, precise enough to place a cut.
function windowTime(ms: number) {
  const totalSeconds = ms / millisecondsPerSecond
  const minutes = Math.floor(totalSeconds / 60)
  return `${minutes}:${(totalSeconds - minutes * 60).toFixed(1).padStart(4, '0')}`
}

// The prepared source window plays on a loop inside the selected range; dragging a thumb jumps the preview to it,
// so the owner sees exactly where the clip will start and end.
export function TrimEditor({ sourceId, duration, range, setRange }: {
  sourceId?: string | null; duration: number; range: Range; setRange: (range: Range) => void
}) {
  const player = useRef<MediaPlayerInstance>(null)
  const seek = (ms: number) => {
    if (player.current) player.current.currentTime = ms / millisecondsPerSecond
  }
  const [start, end] = range

  return (
    <div className="grid gap-3">
      {sourceId
        ? <div data-testid="source-preview" data-source={artifactUrl(sourceId)}>
            <VideoPlayer playerRef={player} className="w-full" source={{ file: artifactUrl(sourceId) }} title="Source preview" muted
              onReady={() => seek(start)}
              onTime={(seconds) => {
                const now = seconds * millisecondsPerSecond
                if (now >= end || now < start - stepMs) seek(start)
              }} />
          </div>
        : <p className="rounded-md border border-dashed border-line p-4 text-sm text-muted-foreground">The source preview is unavailable, but trimming still works.</p>}
      <Slider min={0} max={duration} step={stepMs} minStepsBetweenThumbs={minimumLengthMs / stepMs} value={range}
        thumbLabels={['Clip start', 'Clip end']}
        onValueChange={(next) => {
          const updated: Range = [next[0], next[1]]
          seek(updated[0] !== start ? updated[0] : updated[1])
          setRange(updated)
        }}
        onValueCommit={(next) => seek(next[0])} />
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="tabular-nums">{windowTime(start)} <span className="text-muted-foreground">to</span> {windowTime(end)}</span>
        <span className="text-muted-foreground tabular-nums">{((end - start) / millisecondsPerSecond).toFixed(1)} s of a {(duration / millisecondsPerSecond).toFixed(0)} s source window</span>
      </div>
    </div>
  )
}
