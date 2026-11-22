import type { Candidate } from './api'
import { offset } from '../../shared/presentation'

export function MomentTimeline({ candidates, end, active, select }: {
  candidates: Candidate[]; end: number; active?: number; select: (id: number) => void
}) {
  if (!candidates.length) return null
  const duration = candidates.reduce((max, c) => Math.max(max, c.end_ms), end)
  if (!duration) return null
  return <div className="moment-timeline"><div className="moment-track" role="group" aria-label="Moment timeline">
    {candidates.map(c => <button key={c.id} aria-label={`Preview range ${offset(c.start_ms)} to ${offset(c.end_ms)}`}
      aria-pressed={c.id === active} onClick={() => select(c.id)}
      style={{ left: (100*c.start_ms/duration)+'%', width: (100*(c.end_ms-c.start_ms)/duration)+'%' }} />)}
  </div><div className="flex justify-between text-xs text-muted"><span>{offset(0)}</span><span>{offset(duration)}</span></div></div>
}
