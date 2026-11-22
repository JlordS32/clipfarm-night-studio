import { label } from '../../shared/presentation'
import type { ActivityEvent } from './api'

// Bookkeeping events that would drown out what the owner cares about.
export const routineKinds = new Set(['claimed', 'invocation_reserved'])

const stageLabels: Record<string, string> = {
  prepare: 'prepared', select: 'cut chosen by the editor', render: 'rendered', assess: 'checked by the editor',
}
const reviewLabels: Record<string, string> = {
  approve: 'Clip approved', reject: 'Clip rejected', changes_requested: 'Changes requested on a clip',
}

type Entry = { text: string; to?: string }

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export function describe(event: ActivityEvent): Entry {
  const data = event.data
  const recording = text(data.scan_id) ? `/recordings/${encodeURIComponent(text(data.scan_id))}` : undefined
  const run = event.run_id ? `/runs/${encodeURIComponent(event.run_id)}` : undefined
  const name = text(data.name) || 'a recording'
  switch (event.kind) {
    case 'scan_created': return { text: `Scan started: ${name}`, to: recording }
    case 'scan_finished': {
      const moments = typeof data.moments === 'number' ? data.moments : 0
      const outcomes: Record<string, string> = {
        ready: `Found ${moments} moments in ${name}`,
        no_candidates: `No moments found in ${name}`,
        partial: `Partly scanned ${name}: ${moments} moments`,
        failed: `Scan failed: ${name}`,
        cancelled: `Scan stopped: ${name}`,
      }
      return { text: outcomes[text(data.state)] ?? `Scan finished: ${name}`, to: recording }
    }
    case 'submitted': return { text: 'Clip job queued', to: run }
    case 'completed': {
      const stage = text(data.stage)
      return { text: `Clip ${stageLabels[stage] ?? `${stage} finished`}`, to: stage === 'assess' ? `/clips/${encodeURIComponent(event.run_id ?? '')}` : run }
    }
    case 'failed': return { text: `Clip job stopped: ${label(text(data.state))} at ${text(data.stage) || 'a stage'}`, to: run }
    case 'reviewed': return { text: reviewLabels[text(data.action)] ?? 'Clip reviewed', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'settings_updated': {
      const changed = Array.isArray(data.changed) ? data.changed.map((item) => label(String(item))).join(', ') : ''
      return { text: changed ? `Settings changed: ${changed}` : 'Settings changed', to: '/settings' }
    }
    case 'account_state': return { text: `Editorial account ${label(text(data.state))}` }
    case 'account_resumed': return { text: 'Editorial account resumed' }
    default: return { text: label(event.kind).replace(/^./, (first) => first.toUpperCase()), to: run }
  }
}
