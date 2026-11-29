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

const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'])
const twitchHosts = new Set(['twitch.tv', 'www.twitch.tv', 'm.twitch.tv'])

// The source page opened at the clip's first second: YouTube takes `t=90s`, Twitch VODs `t=1h2m3s`. Other sites,
// or an unknown start, keep the plain link.
export function sourceAtClip(url: string, startMs: number | undefined) {
  if (startMs === undefined || startMs < 0) return url
  const target = URL.parse(url)
  if (!target) return url
  const seconds = Math.floor(startMs / 1000)
  if (youtubeHosts.has(target.hostname)) target.searchParams.set('t', `${seconds}s`)
  else if (twitchHosts.has(target.hostname)) {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor(seconds / 60) % 60
    target.searchParams.set('t', `${hours}h${minutes}m${seconds % 60}s`)
  } else return url
  return target.href
}
