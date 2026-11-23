import type { CSSProperties } from 'react'
import type { Candidate, ScanDetail } from './api'
import { strengthLabel } from './presentation'
import { reading, signalLabels, signalOrder, strongPercentile, topShare, type Reading } from './signal-readings'

const percent = 100
// Even a weak reading shows a sliver, so an observed signal never looks like an empty meter.
const minimumMeter = 0.12
const minimumBar = 0.04

function describeReading(name: string, value: Reading) {
  const label = signalLabels[name] ?? name
  if (value.state === 'unavailable') return `${label} unavailable`
  if (value.state === 'quiet') return `${label} quiet`
  return `${label} ${topShare(value.percentile).toLowerCase()}`
}

// Three small level meters, one per signal, filled to the moment's share of the recording.
export function SignalMeters({ scan, moment }: { scan: ScanDetail; moment: Candidate }) {
  if (!scan.signals) return null
  const readings = signalOrder.map((name) => [name, reading(scan, moment, name)] as const)
  return <span className="signal-meters" role="img" aria-label={readings.map(([name, value]) => describeReading(name, value)).join(', ')}>
    {readings.map(([name, value]) => <span key={name} className="signal-meter" data-state={value.state}
      data-strong={value.state === 'reading' && value.percentile >= strongPercentile ? 'true' : undefined}
      style={value.state === 'reading' ? { '--level': `${Math.max(minimumMeter, value.percentile) * percent}%` } as CSSProperties : undefined} />)}
  </span>
}

export function WhyThisMoment({ scan, moment, rank, ranked, score, scanning }: {
  scan: ScanDetail; moment: Candidate; rank: number; ranked: number; score: number | undefined; scanning: boolean
}) {
  const words = moment.evidence.chat_words?.slice(0, 3) ?? []
  const peak = moment.evidence.peak_rise_db ?? moment.strength
  const detail: Record<string, string | undefined> = {
    audio_rise: peak > 0 ? `peaks ${strengthLabel(peak)} over the rolling baseline` : undefined,
    chat: words.length ? words.map((word) => `“${word}”`).join(', ') : undefined,
  }
  return <section className="panel grid gap-3" aria-labelledby="why-moment">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="why-moment" className="font-medium">Why this moment</h2>
      {score !== undefined && <p className="flex items-baseline gap-2 text-sm text-muted-foreground tabular-nums">
        <span className="moment-score-figure">{score}</span><span>score · ranked {rank} of {ranked} by agreement across signals</span>
      </p>}
    </div>
    {!scan.signals && <>
      <p className="text-sm">Audio rose {strengthLabel(moment.strength)} above the recording's rolling baseline.</p>
      {!scanning && <p className="text-sm text-muted-foreground">This recording was ranked on audio alone. Rescan to rank it with Most replayed and chat as well.</p>}
    </>}
    {scan.signals && <dl className="why-signals">
      {signalOrder.map((name) => {
        const value = reading(scan, moment, name)
        return <div key={name} data-state={value.state}>
          <dt>{signalLabels[name]}</dt>
          <dd className="why-bar" aria-hidden="true">
            {value.state === 'reading' && <span data-strong={value.percentile >= strongPercentile ? 'true' : undefined}
              style={{ width: `${Math.max(minimumBar, value.percentile) * percent}%` }} />}
          </dd>
          <dd className="text-sm">
            {value.state === 'unavailable' && <span className="text-muted-foreground">{value.reason}</span>}
            {value.state === 'quiet' && <span className="text-muted-foreground">Quiet in this window</span>}
            {value.state === 'reading' && <>
              <span className="tabular-nums">{topShare(value.percentile)} of this stream</span>
              {value.nominated && <span className="text-muted-foreground"> · proposed it</span>}
              {detail[name] && <span className="block text-muted-foreground">{detail[name]}</span>}
            </>}
          </dd>
        </div>
      })}
    </dl>}
  </section>
}
