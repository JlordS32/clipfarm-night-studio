import type { Candidate, ScanDetail } from './api'
import { strengthLabel } from './presentation'

// The signals in the order the page always shows them, so meters line up from row to row.
// Most replayed still counts toward the score when YouTube has it, but it is rarely there for streams, so the
// page leaves it out.
export const signalOrder = ['audio_rise', 'chat'] as const
export const signalLabels: Record<string, string> = { audio_rise: 'Audio', heatmap: 'Most replayed', chat: 'Chat' }
const unavailableReasons: Record<string, string> = {
  no_heatmap: 'No Most replayed graph for this video',
  no_chat_replay: 'No chat replay for this recording',
  fetch_failed: 'Could not be downloaded',
  unsupported_provider: 'Not available for this provider',
}
// A signal at or above this share of its own recording counts as strong, the same line the backend uses for
// agreement between signal families.
export const strongPercentile = 0.9
const percent = 100

export type Reading =
  | { state: 'unavailable'; reason: string }
  | { state: 'reading'; percentile: number; nominated: boolean }
  | { state: 'quiet' }

function scanSignal(scan: ScanDetail, name: string) {
  return scan.signals?.find((signal) => signal.name === name)
}

// What one signal says about one moment: its strongest share of the recording inside the window, nothing
// observed there, or not available for the whole recording.
export function reading(scan: ScanDetail, moment: Candidate, name: string): Reading {
  const status = scanSignal(scan, name)
  if (status?.state === 'unavailable') {
    return { state: 'unavailable', reason: unavailableReasons[status.reason ?? ''] ?? 'Unavailable' }
  }
  const contribution = moment.signals?.find((signal) => signal.name === name)
  if (contribution) return { state: 'reading', percentile: contribution.percentile, nominated: contribution.nominated }
  return { state: 'quiet' }
}

// The fused score on a 0-100 scale where 100 is this recording's best moment. The raw score (reciprocal rank
// agreement, about 0.01-0.06) has no meaning on its own; relative to the best moment it reads at a glance.
export function relativeScore(score: number | null | undefined, best: number) {
  return score == null || best <= 0 ? undefined : Math.round((score / best) * percent)
}

export function topShare(percentile: number) {
  const top = (1 - percentile) * percent
  if (top < 0.1) return 'Top 0.1%'
  return `Top ${top < 1 ? top.toFixed(1) : Math.round(top)}%`
}

// One plain line naming what proposed the moment, with the detail a person would want to hear first.
export function momentReason(moment: Candidate) {
  const words = moment.evidence.chat_words?.slice(0, 3) ?? []
  const nominated = (moment.evidence.nominated_by ?? []).filter((name) => (signalOrder as readonly string[]).includes(name))
  if (!nominated.length) return `Loud ${strengthLabel(moment.strength)}`
  return nominated.map((name) => {
    if (name === 'chat') return words.length ? `Chat: ${words.map((word) => `“${word}”`).join(', ')}` : 'Chat spike'
    if (name === 'audio_rise') return `Loud ${strengthLabel(moment.evidence.peak_rise_db ?? moment.strength)}`
    return signalLabels[name] ?? name
  }).join(' · ')
}

