import type { Candidate } from './api'
import { offset } from '../../shared/presentation'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function MomentTimeline({ candidates, end, active, select }: {
  candidates: Candidate[]; end: number; active?: number; select: (id: number) => void
}) {
  if (!candidates.length) return null
  const duration = candidates.reduce((max, c) => Math.max(max, c.end_ms), end)
  if (!duration) return null
  const scores = candidates.flatMap((candidate) => candidate.score ?? [])
  const ranked = scores.length > 0
  const values = ranked ? scores : candidates.map((candidate) => candidate.strength)
  const minimum = Math.min(...values)
  const range = Math.max(...values) - minimum || 1
  const heat = (candidate: Candidate) => {
    const value = ranked ? candidate.score ?? minimum : candidate.strength
    const share = Math.round(25 + 65 * (value - minimum) / range)
    return `color-mix(in srgb, var(--color-primary) ${share}%, #3a3a40)`
  }
  return <div className="moment-timeline"><div className="moment-track" role="group" aria-label="Moment timeline">
    {candidates.map(c => <Tooltip key={c.id}>
      <TooltipTrigger asChild><button aria-label={`Preview range ${offset(c.start_ms)} to ${offset(c.end_ms)}`}
        aria-pressed={c.id === active} onClick={() => select(c.id)}
        style={{ left: (100*c.start_ms/duration)+'%', width: (100*(c.end_ms-c.start_ms)/duration)+'%', background: c.id === active ? undefined : heat(c) }} /></TooltipTrigger>
      <TooltipContent>{offset(c.start_ms)} to {offset(c.end_ms)}</TooltipContent>
    </Tooltip>)}
  </div><div className="flex justify-between text-xs text-muted-foreground"><span>{offset(0)}</span><span>{offset(duration)}</span></div></div>
}
