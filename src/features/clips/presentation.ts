import { clipCompleteState, type Clip } from './api'

export { layoutNames } from '../../shared/clip-layout'

const closedDispositions = new Set(['reject', 'changes_requested'])

export function loadedClips(pages: Clip[][] | undefined) {
  return [...new Map(pages?.flat().map(clip => [clip.run_id, clip])).values()]
}

export function reviewGroup(clip: Clip) {
  if (clip.approved_revision_id === clip.current_revision_id || closedDispositions.has(clip.disposition ?? '')) return 'reviewed'
  return clip.state === clipCompleteState ? 'ready' : 'assessing'
}

export function clipStatus(clip: Clip) {
  if (clip.approved_revision_id === clip.current_revision_id) return { text: 'Approved', tone: 'live', group: 'approved' }
  if (clip.disposition === 'reject') return { text: 'Rejected', tone: 'neutral', group: 'rejected' }
  if (clip.disposition === 'changes_requested') return { text: 'Changes requested', tone: 'neutral', group: 'changes_requested' }
  if (clip.state === clipCompleteState) return { text: 'Needs review', tone: 'wait', group: 'review' }
  if (clip.state === 'running') return { text: clip.assessment ? 'Running' : 'Assessing', tone: 'active', group: 'other' }
  const state = clip.state.replaceAll('_', ' ')
  return { text: state.charAt(0).toUpperCase() + state.slice(1), tone: 'neutral', group: 'other' }
}

export function clipTitle(clip: Clip) {
  return clip.decision?.title || `Clip ${clip.current_revision_id}`
}

export function clipLink(clip: Clip) {
  return `/clips/${encodeURIComponent(clip.run_id)}`
}

export function revisionNumber(index: number) {
  return index + 1
}
