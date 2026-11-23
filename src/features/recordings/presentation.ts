import type { Candidate } from './api'

type Titled = { name?: string | null; creator?: string | null; url: string }

export function recordingTitle(scan: Titled) {
  return scan.name || scan.creator || scan.url
}

export type Tone = 'live' | 'wait' | 'active' | 'neutral' | 'alert'
export type Production = { text: string; tone: Tone; clipReady: boolean; removed?: 'clip' | 'job' }

export const scanLabels: Record<string, string> = {
  queued: 'Waiting for the scanner',
  scanning: 'Scanning recording',
  ready: 'Awaiting your picks',
  no_candidates: 'No moments found',
  partial: 'Partial coverage: some of the recording could not be scanned',
  failed: 'Scan failed',
  cancelled: 'Scan cancelled',
}

// After the audio pass reaches the end, the scan stays `scanning` while it downloads chat replay and ranks moments.
export function isRanking(scan: { state: string; scanned_through_ms: number; scan_end_ms: number | null }) {
  return scan.state === 'scanning' && scan.scan_end_ms !== null && scan.scanned_through_ms >= scan.scan_end_ms
}

export function scanStatusLabel(scan: { state: string; scanned_through_ms: number; scan_end_ms: number | null }) {
  return isRanking(scan) ? 'Ranking moments' : scanLabels[scan.state]
}

const pausedStates = new Set(['blocked', 'waiting_quota', 'auth_required'])

// Plain-language production status for a picked moment, from its run summary.
export function production(candidate: Candidate): Production | undefined {
  const run = candidate.run
  if (candidate.state === 'requested') return { text: 'Waiting for queue capacity', tone: 'wait', clipReady: false }
  if (!run) return candidate.state === 'queued' ? { text: 'Queued for production', tone: 'active', clipReady: false } : undefined
  if (run.deleted_at) return { text: 'Clip job deleted', tone: 'alert', clipReady: false, removed: 'job' }
  if (run.clip_deleted_at) return { text: 'Clip deleted', tone: 'alert', clipReady: false, removed: 'clip' }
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

export function orderMoments(candidates: Candidate[], byTime: boolean) {
  return candidates.toSorted((first, second) => {
    const firstScore = first.score ?? -Infinity
    const secondScore = second.score ?? -Infinity
    if (!byTime && firstScore !== secondScore) return secondScore - firstScore
    return first.start_ms - second.start_ms || first.id - second.id
  })
}

export function signalsAgree(moment: Candidate) {
  return new Set(moment.evidence.agreeing_families).size >= 2
}

const millisecondsPerSecond = 1_000

// Embedded players play the moment in place. YouTube honours both bounds; Twitch only a start.
// The YouTube video ID of a recording link, for players that take an ID rather than an embed URL.
export function youtubeVideoId(recordingUrl: string) {
  const url = URL.parse(recordingUrl)
  return url?.hostname === 'www.youtube.com' ? url.searchParams.get('v') ?? undefined : undefined
}

export function embedUrl(recordingUrl: string, startMs: number, endMs: number) {
  const url = URL.parse(recordingUrl)
  if (!url) return undefined
  const start = Math.floor(startMs / millisecondsPerSecond)
  const end = Math.ceil(endMs / millisecondsPerSecond)
  const youtubeId = url.hostname === 'www.youtube.com' ? url.searchParams.get('v') : null
  if (youtubeId) {
    const params = new URLSearchParams({ start: String(start), end: String(end), autoplay: '1', rel: '0' })
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?${params}`
  }
  const twitchId = url.hostname === 'www.twitch.tv' ? /^\/videos\/(\d+)$/.exec(url.pathname)?.[1] : undefined
  if (twitchId) {
    const hours = Math.floor(start / 3_600)
    const minutes = Math.floor(start / 60) % 60
    const params = new URLSearchParams({
      video: `v${twitchId}`, time: `${hours}h${minutes}m${start % 60}s`, parent: window.location.hostname, autoplay: 'true',
    })
    return `https://player.twitch.tv/?${params}`
  }
  return undefined
}
