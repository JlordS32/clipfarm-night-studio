import type { Candidate } from './api'
import { offset } from '../../shared/presentation'

export function MomentTimeline({ candidates, end, active, select }: {
  candidates: Candidate[]; end: number; active?: number; select: (id: number) => void
}) {
  if (!candidates.length) return null
  const duration = candidates.reduce((max, c) => Math.max(max, c.end_ms), end)
  if (!duration) return null
  const strengths = candidates.map(c => c.strength)
  const quietest = Math.min(...strengths)
  const range = Math.max(...strengths) - quietest || 1
  // Mix the accent into the mark by relative loudness within this recording, from faint to vivid.
  const heat = (strength: number) => {
    const share = Math.round(25 + 65 * (strength - quietest) / range)
    return `color-mix(in srgb, var(--color-accent) ${share}%, #3a3a40)`
  }
  return <div className="moment-timeline"><div className="moment-track" role="group" aria-label="Moment timeline">
    {candidates.map(c => <button key={c.id} aria-label={`Preview range ${offset(c.start_ms)} to ${offset(c.end_ms)}`}
      aria-pressed={c.id === active} onClick={() => select(c.id)}
      style={{ left: (100*c.start_ms/duration)+'%', width: (100*(c.end_ms-c.start_ms)/duration)+'%', background: c.id === active ? undefined : heat(c.strength) }} />)}
  </div><div className="flex justify-between text-xs text-muted"><span>{offset(0)}</span><span>{offset(duration)}</span></div></div>
}
