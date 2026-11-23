import { offset, sentence } from '../../shared/presentation'
import type { Candidate, ScanDetail } from './api'
import { signalsAgree, strengthLabel } from './presentation'

const signalNames: Record<string, { scan: string; moment: string }> = {
  audio_rise: { scan: 'Audio', moment: 'Loud' },
  heatmap: { scan: 'Most replayed', moment: 'Most replayed' },
  chat: { scan: 'Chat', moment: 'Chat spike' },
}
const unavailableReasons: Record<string, string> = {
  no_heatmap: 'No Most replayed graph',
  no_chat_replay: 'No chat replay',
  unsupported_provider: 'Unavailable for this recording provider',
}
const millisecondsPerSecond = 1000

export function ScanSignals({ signals, recordingUrl }: { signals: ScanDetail['signals']; recordingUrl: string }) {
  if (!signals?.length) return null
  const twitch = URL.parse(recordingUrl)?.hostname?.endsWith('twitch.tv')
  return <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
    <span className="text-muted-foreground">Signals</span>
    <ul aria-label="Detection signals" className="flex flex-wrap gap-x-3 gap-y-1">
      {signals.filter((signal) => signal.name !== 'heatmap').map((signal) => {
        const name = signalNames[signal.name]?.scan ?? sentence(signal.name)
        const unavailable = signal.state === 'unavailable'
        const reason = signal.reason === 'fetch_failed' ? `${name} could not be downloaded`
          : signal.reason === 'unsupported_provider' && twitch ? 'Not available for Twitch'
          : unavailableReasons[signal.reason ?? ''] ?? (signal.reason ? sentence(signal.reason) : 'Unavailable')
        return <li key={signal.name} title={unavailable ? reason : undefined}
          className={unavailable ? 'text-muted-foreground' : 'text-ink'}>
          {name}
          {unavailable && <span className="sr-only"> ({reason})</span>}
          {!unavailable && signal.reaction_delay_ms != null && ` (delay ${signal.reaction_delay_ms / millisecondsPerSecond} s)`}
          {!unavailable && signal.observed_until_ms != null && ` · until ${offset(signal.observed_until_ms)}`}
        </li>
      })}
    </ul>
  </div>
}

export function MomentSignals({ moment }: { moment: Candidate }) {
  const nominees = [...new Set(moment.evidence.nominated_by ?? moment.signals?.filter((signal) => signal.nominated).map((signal) => signal.name))]
  if (!nominees.length) return moment.score == null && moment.evidence.kind !== 'fused'
    ? <span className="font-mono text-xs font-normal text-muted-foreground">{strengthLabel(moment.strength)}</span> : null
  const agrees = signalsAgree(moment)
  return <span className="inline-flex flex-wrap items-center gap-1">
    {nominees.map((id) => <span key={id} title={id === 'audio_rise' ? `${strengthLabel(moment.strength)} audio rise` : undefined}
      className={`rounded border px-1.5 py-0.5 text-xs font-normal ${agrees ? 'border-primary/30 text-primary' : 'border-line text-muted-foreground'}`}>
      {signalNames[id]?.moment ?? sentence(id)}
    </span>)}
    {agrees && <span className="sr-only">Multiple signal families agree</span>}
  </span>
}

export function MomentChatWords({ moment }: { moment: Candidate }) {
  const words = moment.evidence.chat_words?.slice(0, 3)
  if (!words?.length) return null
  return <span className="block wrap-anywhere text-xs text-muted-foreground">
    Chat repeated {words.map((word) => `“${word}”`).join(', ')}
  </span>
}
