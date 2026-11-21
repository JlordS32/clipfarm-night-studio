import type { Candidate } from './api'

// Editorial models from the verified Codex CLI catalog that suit clip judgment. The backend still
// checks the catalog and the account plan; a model the plan lacks leaves the run blocked.
export const editorialModels = [
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol (recommended, tested)' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra (balanced, lighter on usage)' },
  { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna (fast, for bulk picks)' },
  { id: 'gpt-6-astra', label: 'GPT-6 Astra (most capable, heaviest on usage)' },
] as const
export const defaultEditorialModel = editorialModels[0].id

export type Tone = 'live' | 'wait' | 'active' | 'neutral'
export type Production = { text: string; tone: Tone; clipReady: boolean }

export const scanLabels: Record<string, string> = {
  queued: 'Waiting for the scanner',
  scanning: 'Scanning recording',
  ready: 'Awaiting your picks',
  no_candidates: 'No moments found',
  partial: 'Partial coverage: some of the recording could not be scanned',
  failed: 'Scan failed',
  cancelled: 'Scan cancelled',
}

const pausedStates = new Set(['blocked', 'waiting_quota', 'auth_required'])

// Plain-language production status for a picked moment, from its run summary.
export function production(candidate: Candidate): Production | undefined {
  const run = candidate.run
  if (candidate.state === 'requested') return { text: 'Waiting for queue capacity', tone: 'wait', clipReady: false }
  if (!run) return candidate.state === 'queued' ? { text: 'Queued for production', tone: 'active', clipReady: false } : undefined
  if (run.state === 'queued') return { text: 'Queued for production', tone: 'active', clipReady: false }
  if (run.state === 'running') return { text: 'In production', tone: 'active', clipReady: false }
  if (pausedStates.has(run.state)) return { text: `Paused: ${run.state.replaceAll('_', ' ')}`, tone: 'wait', clipReady: false }
  if (run.state === 'succeeded') {
    if (run.current_revision_id) return { text: 'Clip ready', tone: 'live', clipReady: true }
    if (run.disposition === 'reject') return { text: 'Editor skipped this moment', tone: 'neutral', clipReady: false }
    return { text: 'Editor unsure, no clip made', tone: 'wait', clipReady: false }
  }
  return { text: `Production ${run.state}`, tone: 'neutral', clipReady: false }
}

export function strengthLabel(decibels: number) {
  return `+${decibels.toFixed(1)} dB`
}
