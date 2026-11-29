import { sentence } from '../../shared/presentation'
import type { JobGroup, Run } from './api'

export const jobGroups: { id: JobGroup; label: string; states: string[]; tone: string; empty: string }[] = [
  { id: 'active', label: 'Running', states: ['queued', 'running'], tone: 'active', empty: 'Nothing is queued or running.' },
  { id: 'waiting', label: 'Waiting', states: ['waiting_quota', 'auth_required', 'blocked'], tone: 'wait', empty: 'No clip jobs are waiting on the model account.' },
  { id: 'failed', label: 'Failed', states: ['failed', 'expired'], tone: 'alert', empty: 'No failed clip jobs.' },
  { id: 'passed', label: 'Passed', states: [], tone: 'wait', empty: 'The editor hasn’t passed on any moments.' },
  { id: 'done', label: 'Done', states: ['succeeded', 'cancelled'], tone: 'live', empty: 'No finished clip jobs yet.' },
]

export function isPassed(run: Run) {
  return run.state === 'succeeded' && run.disposition === 'reject' && run.current_revision_id === null
}

export function jobGroup(run: Run) {
  if (isPassed(run)) return 'passed'
  return jobGroups.find((group) => group.states.includes(run.state))?.id
}

export function jobOutcome(run: Run) {
  if (isPassed(run)) return { label: 'Editor passed · no clip', tone: 'wait' }
  if (run.state !== 'succeeded') {
    return { label: sentence(run.state), tone: jobGroups.find((group) => group.id === jobGroup(run))?.tone }
  }
  if (run.current_revision_id === null) {
    return { label: run.disposition === 'needs_review' ? 'Needs review · no clip' : 'Completed · no clip', tone: 'wait' }
  }
  if (run.disposition === 'reject') return { label: 'Clip rejected', tone: 'wait' }
  if (run.disposition === 'changes_requested') return { label: 'Changes requested', tone: 'wait' }
  if (run.approved_revision_id === run.current_revision_id || run.disposition === 'approve') {
    return { label: 'Clip ready', tone: 'live' }
  }
  return { label: 'In review', tone: 'wait' }
}
