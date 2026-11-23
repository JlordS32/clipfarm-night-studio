import type { PointerEvent } from 'react'
import { offset } from '../../shared/presentation'
import type { Candidate, ScanDetail, SignalLanes as Lanes } from './api'
import { signalLabels, signalOrder } from './signal-readings'

const laneHeight = 40
const millisecondsPerSecond = 1000
const millisecondsPerMinute = 60_000
// Steps for the time axis, so a recording of any length gets four to eight labels on whole minutes or hours.
const tickSteps = [5, 10, 15, 20, 30, 60, 90, 120, 180, 240].map((minutes) => minutes * millisecondsPerMinute)
const minimumTicks = 4

function ticks(duration: number) {
  const step = tickSteps.find((candidate) => duration / candidate <= 8 && duration / candidate >= minimumTicks)
    ?? tickSteps.findLast((candidate) => duration / candidate >= 1) ?? duration
  const marks: number[] = []
  for (let at = step; at < duration; at += step) marks.push(at)
  return marks
}

// One lane drawn as filled columns scaled to its own peak; a stretch with nothing observed leaves a gap.
function lanePath(values: (number | null)[]) {
  const peak = Math.max(0, ...values.map((value) => value ?? 0)) || 1
  return values.map((value, index) => {
    if (value === null || value <= 0) return ''
    const height = (value / peak) * laneHeight
    return `M${index} ${laneHeight}V${(laneHeight - height).toFixed(2)}H${index + 1}V${laneHeight}Z`
  }).join('')
}

function nearestMoment(candidates: Candidate[], at: number) {
  return candidates.reduce<Candidate | undefined>((best, candidate) => {
    const distance = at < candidate.start_ms ? candidate.start_ms - at : at > candidate.end_ms ? at - candidate.end_ms : 0
    const bestDistance = best ? (at < best.start_ms ? best.start_ms - at : at > best.end_ms ? at - best.end_ms : 0) : Infinity
    return distance < bestDistance ? candidate : best
  }, undefined)
}

export function SignalLanes({ scan, lanes, candidates, active, select }: {
  scan: ScanDetail; lanes: Lanes; candidates: Candidate[]; active?: number; select: (id: number) => void
}) {
  const points = Math.max(...lanes.lanes.map((lane) => lane.values.length), 1)
  const duration = points * lanes.step_ms
  const byName = new Map(lanes.lanes.map((lane) => [lane.name, lane]))
  const statuses = new Map(scan.signals?.map((signal) => [signal.name, signal]))
  const position = (ms: number) => `${(100 * ms) / duration}%`
  const delay = statuses.get('chat')?.reaction_delay_ms
  const delayNote = delay ? `Chat moved ${delay / millisecondsPerSecond} s earlier to meet what it reacts to. ` : ''

  function jump(event: PointerEvent<HTMLDivElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    const moment = nearestMoment(candidates, ((event.clientX - area.left) / area.width) * duration)
    if (moment) select(moment.id)
  }

  return <section className="panel grid gap-3" aria-labelledby="signal-lanes">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="signal-lanes" className="font-medium">Signals across the stream</h2>
      <p className="text-sm text-muted-foreground">{delayNote}Click a lane to play the nearest moment</p>
    </div>
    <div className="signal-board">
      {signalOrder.map((name) => {
        const lane = byName.get(name)
        const status = statuses.get(name)
        return <div key={name} className="signal-lane">
          <div className="signal-lane-label">
            <span>{signalLabels[name]}</span>
            {lane && <small>{lane.unit}</small>}
          </div>
          {lane
            ? <div className="signal-lane-plot" onPointerDown={jump} role="presentation">
                {candidates.map((candidate) => <span key={candidate.id} className="signal-window"
                  data-active={candidate.id === active ? 'true' : undefined}
                  style={{ left: position(candidate.start_ms), width: position(candidate.end_ms - candidate.start_ms) }} />)}
                <svg viewBox={`0 0 ${points} ${laneHeight}`} preserveAspectRatio="none" aria-hidden="true">
                  <path d={lanePath(lane.values)} />
                </svg>
              </div>
            : <div className="signal-lane-plot" data-unavailable="true">
                <span className="text-xs text-muted-foreground">{status?.state === 'unavailable' ? 'Not available for this recording' : 'Not observed'}</span>
              </div>}
        </div>
      })}
      <div className="signal-axis" aria-hidden="true">
        <span />
        <div>
          {ticks(duration).map((at, index) => <span key={at} data-minor={index % 2 ? 'true' : undefined} style={{ left: position(at) }}>{offset(at)}</span>)}
        </div>
      </div>
    </div>
    <p className="sr-only">Moments are listed beside the player; the lanes show the same windows over each signal.</p>
  </section>
}
