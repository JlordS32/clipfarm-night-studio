import type { ActivityEvent } from './api'

export type Category = 'recording' | 'production' | 'review' | 'problem' | 'deletion' | 'workspace'

// Each event kind belongs to one colour-coded category; failures and a stalled model account count as problems.
export const categories: { id: Category; label: string; chip: string }[] = [
  { id: 'recording', label: 'Recordings', chip: 'Recording' },
  { id: 'production', label: 'Clip jobs', chip: 'Clip job' },
  { id: 'review', label: 'Reviews & edits', chip: 'Review' },
  { id: 'problem', label: 'Problems', chip: 'Problem' },
  { id: 'deletion', label: 'Deletions', chip: 'Deletion' },
  { id: 'workspace', label: 'Settings & account', chip: 'Workspace' },
]

const kindCategories: Record<string, Category> = {
  scan_created: 'recording', scan_restarted: 'recording', scan_finished: 'recording',
  submitted: 'production', claimed: 'production', completed: 'production', retried: 'production',
  invocation_reserved: 'production', invocation_reconciled: 'production', lease_expired: 'production',
  reviewed: 'review', clip_edit_queued: 'review',
  failed: 'problem', expired: 'problem', cancelled: 'problem',
  clip_deleted: 'deletion', clips_cleared: 'deletion', run_deleted: 'deletion', recording_deleted: 'deletion', storage_cleaned: 'deletion',
  settings_updated: 'workspace', account_state: 'workspace', account_resumed: 'workspace', runs_moved: 'production',
  streamer_updated: 'workspace', streamer_merged: 'workspace',
  publication_queued: 'production', publication_published: 'production',
  publication_failed: 'problem', publication_unconfirmed: 'problem', channel_reconnect_required: 'problem', publishing_quota_reached: 'problem',
  channel_connected: 'workspace', channel_disconnected: 'workspace',
}
const failedScanStates = new Set(['failed', 'cancelled'])

export function categoryOf(event: ActivityEvent): Category {
  if (event.kind === 'scan_finished' && failedScanStates.has(String(event.data.state))) return 'problem'
  if (event.kind === 'account_state' && event.data.state !== 'ready') return 'problem'
  return kindCategories[event.kind] ?? (event.run_id ? 'production' : 'workspace')
}

export const categoryChip = (category: Category) => categories.find(item => item.id === category)?.chip ?? category
