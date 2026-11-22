import { clipCompleteState, type Clip } from './api'

export const layoutNames: Record<string, string> = { stack: 'Facecam + title + gameplay', react: 'Facecam + gameplay', fill: 'Gameplay crop', blur: 'Blurred background' }

const closedDispositions = new Set(['reject', 'changes_requested'])

export function loadedClips(pages: Clip[][] | undefined) {
  return [...new Map(pages?.flat().map(clip => [clip.run_id, clip])).values()]
}

export function reviewGroup(clip: Clip) {
  if (clip.approved_revision_id === clip.current_revision_id || closedDispositions.has(clip.disposition ?? '')) return 'reviewed'
  return clip.state === clipCompleteState ? 'ready' : 'assessing'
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
