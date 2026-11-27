import { label } from '../../shared/presentation'
import type { ActivityEvent } from './api'

// Bookkeeping events that would drown out what the owner cares about.
// A worker lease expiring is automatic recovery: the job is requeued without the owner doing anything.
export const routineKinds = new Set(['claimed', 'invocation_reserved', 'invocation_reconciled', 'lease_expired'])

const stageLabels: Record<string, string> = {
  prepare: 'prepared', select: 'cut chosen by the editor', render: 'rendered', assess: 'checked by the editor',
}
// Where a clip job stopped, in the words the owner sees in the app.
const stoppedAt: Record<string, string> = {
  prepare: 'while preparing', select: 'while the AI editor chose the cut', render: 'while rendering', assess: 'during the final check',
}
const providerNames: Record<string, string> = {
  codex: 'Codex', claude: 'Claude Code', anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter', compatible: 'Your API server',
}
const accountStates: Record<string, string> = {
  ready: 'is ready again', waiting_quota: 'reached its usage limit', auth_required: 'needs you to sign in again', blocked: 'paused your clip jobs',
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
    case 'scan_restarted': return { text: data.mode === 'resume' ? `Ranking ${name} again` : `Rescanning ${name}`, to: recording }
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
    case 'failed': {
      const where = stoppedAt[text(data.stage)]
      return { text: where ? `A clip stopped ${where}` : 'A clip couldn’t be finished', to: run }
    }
    case 'reviewed': return { text: reviewLabels[text(data.action)] ?? 'Clip reviewed', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'settings_updated': {
      const changed = Array.isArray(data.changed) ? data.changed.map((item) => label(String(item))).join(', ') : ''
      return { text: changed ? `Settings changed: ${changed}` : 'Settings changed', to: '/settings' }
    }
    case 'clip_edit_queued': return { text: 'Edit requested: rendering a new version', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : run }
    case 'retried': return { text: 'Clip job retried', to: run }
    case 'cancelled': return { text: 'Clip job cancelled', to: run }
    case 'expired': return { text: 'Clip job expired before it finished', to: run }
    case 'lease_expired': return { text: 'A worker stopped responding; the job was requeued', to: run }
    case 'invocation_reserved': return { text: 'Model call reserved', to: run }
    case 'invocation_reconciled': return { text: 'Model call reconciled', to: run }
    case 'claimed': return { text: `Worker picked up the ${text(data.stage) || 'next'} stage`, to: run }
    case 'clip_deleted': return { text: 'Clip deleted', to: run }
    case 'clips_cleared': return { text: 'Rendered clips cleared', to: '/settings/system' }
    case 'run_deleted': return { text: 'Clip job deleted' }
    case 'recording_deleted': return { text: 'Recording deleted' }
    case 'storage_cleaned': return { text: 'Unused files cleaned up', to: '/settings' }
    case 'account_state': {
      const name = providerNames[text(data.provider)] ?? 'The AI editor'
      return { text: `${name} ${accountStates[text(data.state)] ?? 'changed state'}`, to: '/settings' }
    }
    case 'account_resumed': return { text: 'Clip jobs resumed' }
    case 'runs_moved': {
      const count = typeof data.count === 'number' ? data.count : 0
      const to = providerNames[text(data.to_provider)] ?? 'another editor'
      return { text: `Moved ${count} clip job${count === 1 ? '' : 's'} to ${to}`, to: '/jobs' }
    }
    case 'publication_queued': return { text: 'Clip queued for YouTube', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'publication_published': return { text: 'Clip published to YouTube', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'publication_failed': return { text: 'A YouTube upload failed', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'publication_unconfirmed': return { text: 'Check whether an upload reached YouTube', to: event.run_id ? `/clips/${encodeURIComponent(event.run_id)}` : undefined }
    case 'channel_connected': return { text: 'YouTube channel connected', to: '/settings/publishing' }
    case 'channel_disconnected': return { text: 'YouTube channel disconnected', to: '/settings/publishing' }
    case 'channel_reconnect_required': return { text: 'A YouTube channel needs you to sign in again', to: '/settings/publishing' }
    case 'publishing_quota_reached': return { text: 'YouTube’s daily upload limit is reached; uploads continue tomorrow', to: '/settings/publishing' }
    case 'streamer_updated': {
      const profile = text(data.profile_id)
      return { text: 'Streamer profile updated', to: profile ? `/streamers/${encodeURIComponent(profile)}` : '/streamers' }
    }
    case 'streamer_merged': {
      const profile = text(data.profile_id)
      return { text: 'Streamer profiles merged', to: profile ? `/streamers/${encodeURIComponent(profile)}` : '/streamers' }
    }
    default: return { text: label(event.kind).replace(/^./, (first) => first.toUpperCase()), to: run }
  }
}
