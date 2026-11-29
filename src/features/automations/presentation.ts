import type { Actions, AutomatedWatch, Conditions, LiveSession, Rule } from './api'

export const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const platformNames = { youtube: 'YouTube', twitch: 'Twitch' } as const
export const clipModeLabels = { editor: 'AI editor', deterministic: 'Automatic cut', proposals: 'Moments only' } as const
export const reviewLabels = { owner: 'You review', editor: 'AI editor reviews' } as const
const millisecondsPerMinute = 60_000
const minutesPerHour = 60

// The observer's reason codes in the owner's words.
const intentReasons: Record<string, string> = {
  no_rule_matched: 'No rule matches this stream',
  rule_skips_recording: 'A rule says watch only',
  category_ineligible: 'Category isn’t on the watch’s list',
  capture_disabled: 'Recording is stopped',
  provider_stale: 'Hasn’t been checked recently',
  provider_unknown_grace: 'Check failed, retrying',
  transition_grace: 'Stream may have ended, waiting to be sure',
  confirmed_offline: 'Offline',
  broadcast_owned_by_alias: 'Recorded through another channel',
}

export const hourLabel = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`

function dayRange(days: number[]) {
  if (days.length === dayNames.length) return undefined
  const sorted = [...days].sort()
  const consecutive = sorted.length > 2 && sorted.every((day, index) => index === 0 || day === sorted[index - 1] + 1)
  return consecutive ? `${dayNames[sorted[0]]}-${dayNames[sorted.at(-1)!]}` : sorted.map((day) => dayNames[day]).join(', ')
}

// Each condition that is set, as one short phrase; nothing set reads as any live stream.
export function conditionPhrases(conditions: Conditions) {
  const phrases: string[] = []
  if (conditions.platforms.length === 1) phrases.push(`${platformNames[conditions.platforms[0]]} only`)
  if (conditions.categories_include.length) phrases.push(`Playing ${conditions.categories_include.join(' or ')}`)
  if (conditions.categories_exclude.length) phrases.push(`Not ${conditions.categories_exclude.join(' or ')}`)
  if (conditions.title_includes.length) phrases.push(`Title has ${conditions.title_includes.map((word) => `“${word}”`).join(' or ')}`)
  if (conditions.title_excludes.length) phrases.push(`Title without ${conditions.title_excludes.map((word) => `“${word}”`).join(' or ')}`)
  const days = conditions.days.length ? dayRange(conditions.days) : undefined
  if (days) phrases.push(days)
  if (conditions.start_hour !== null && conditions.end_hour !== null) {
    phrases.push(`${hourLabel(conditions.start_hour)}-${hourLabel(conditions.end_hour)} ${conditions.timezone.replace(/_/g, ' ')}`)
  }
  if (conditions.min_viewers !== null) phrases.push(`${conditions.min_viewers.toLocaleString()}+ viewers`)
  if (conditions.min_minutes_live !== null) phrases.push(`After ${conditions.min_minutes_live} min live`)
  return phrases.length ? phrases : ['Any live stream']
}

export function actionPhrase(actions: Actions) {
  if (!actions.record) return 'Watch only, don’t record'
  return `Record · ${clipModeLabels[actions.clip_mode]} · ${actions.clips_per_hour} clips an hour · ${reviewLabels[actions.review]}`
}

export function capturedLabel(latestMs: number | null) {
  if (latestMs === null) return 'starting'
  const minutes = Math.floor(latestMs / millisecondsPerMinute)
  if (minutes < minutesPerHour) return `${minutes} min captured`
  return `${Math.floor(minutes / minutesPerHour)} h ${minutes % minutesPerHour} min captured`
}

export type ChannelTone = 'recording' | 'waiting' | 'live' | 'offline' | 'unknown' | 'stopped'

// A channel by its platform and the name people know it by; YouTube's UC… IDs mean nothing to read, so they are left out.
export function channelLabel(watch: AutomatedWatch) {
  const platform = platformNames[watch.provider]
  const readable = watch.provider === 'twitch' || watch.channel_id.startsWith('@')
  return readable ? `${platform} · ${watch.channel_id}` : platform
}

// What one channel is doing right now, and why when it is live but not recorded.
export type ChannelStatus = { tone: ChannelTone; label: string; detail?: string }

export function channelState(watch: AutomatedWatch, session?: LiveSession): ChannelStatus {
  if (!watch.enabled) return { tone: 'stopped', label: 'Stopped', detail: 'Not checked or recorded' }
  const rule = session?.automation?.name ? `by “${session.automation.name}”` : undefined
  if (session?.state === 'pending') {
    return { tone: 'waiting', label: 'Waiting to record', detail: rule }
  }
  if (session?.state === 'recording') {
    return { tone: 'recording', label: 'Recording', detail: [capturedLabel(session.capture.segments.latest_ms), rule].filter(Boolean).join(' · ') }
  }
  if (watch.stale) return { tone: 'unknown', label: 'Not checked', detail: intentReasons.provider_stale }
  if (watch.observed_state === 'live') {
    const viewers = watch.observation?.viewers
    const facts = [watch.observation?.category, typeof viewers === 'number' ? `${viewers.toLocaleString()} watching` : undefined].filter(Boolean).join(' · ')
    return { tone: 'live', label: 'Live', detail: [facts, intentReasons[watch.intent_reason ?? ''] ?? undefined].filter(Boolean).join(' · ') || undefined }
  }
  if (watch.observed_state === 'offline') return { tone: 'offline', label: 'Offline' }
  return { tone: 'unknown', label: 'Unknown', detail: intentReasons[watch.intent_reason ?? ''] ?? 'Waiting for the first check' }
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function activeChannelSession(sessions: LiveSession[], watchId: string) {
  return sessions.find((session) => session.watch_id === watchId && (session.state === 'recording' || session.state === 'pending'))
}

// The screen's first answer: what is being recorded now, what is live but not recorded, and how many are watched.
export function watchSummary(watches: AutomatedWatch[], sessions: LiveSession[], watchedCount: number, watching = true) {
  if (!watchedCount) return 'Watch streamers around the clock and record the live streams your rules pick'
  if (!watching) return `Live watching is off · ${plural(watchedCount, 'streamer')} waiting to be watched`
  const states = watches.map((watch) => channelState(watch, activeChannelSession(sessions, watch.id)))
  const recording = states.filter((state) => state.tone === 'recording').length
  const live = states.filter((state) => state.tone === 'live').length
  const waiting = states.filter((state) => state.tone === 'waiting').length
  const unknown = states.filter((state) => state.tone === 'unknown').length
  const idle = unknown || !watches.length ? 'Waiting for channel checks' : 'Nobody is live right now'
  const parts = [
    recording ? `Recording ${plural(recording, 'stream')}` : live || waiting ? undefined : idle,
    waiting ? `${plural(waiting, 'stream')} waiting for a recorder` : undefined,
    live ? `${plural(live, 'stream')} live but not recorded` : undefined,
    `watching ${plural(watchedCount, 'streamer')}`,
  ].filter(Boolean) as string[]
  const sentence = parts.join(' · ')
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

// The order the backend tries rules in: each streamer's own first, then those for everyone, each by position.
export function evaluationOrder(rules: Rule[]) {
  return [...rules].sort((a, b) => Number(a.profile_id === null) - Number(b.profile_id === null)
    || (a.profile_id ?? '').localeCompare(b.profile_id ?? '') || a.position - b.position)
}

// Most pressing first: what records, then what waits, then what is live, then the rest.
const toneRank: Record<ChannelTone, number> = { recording: 0, waiting: 1, live: 2, unknown: 3, stopped: 4, offline: 5 }
type StreamerProfile = { id: string; name: string; avatar_url?: string | null; provider?: string | null }
export type WatchedStreamer = {
  profile: StreamerProfile
  channels: { watch: AutomatedWatch; state: ChannelStatus }[]
  focus?: { watch: AutomatedWatch; state: ChannelStatus }
}

// One row per watched streamer, showing the channel that matters most right now, busiest streamers first.
export function watchedStreamers(profiles: StreamerProfile[], watches: AutomatedWatch[], sessions: LiveSession[]): WatchedStreamer[] {
  return profiles.map((profile) => {
    const own = watches.filter((watch) => watch.profile_id === profile.id)
    const states = own.map((watch) => ({
      watch, state: channelState(watch, activeChannelSession(sessions, watch.id)),
    }))
    const channels = states.sort((a, b) => toneRank[a.state.tone] - toneRank[b.state.tone])
    return { profile, channels, focus: channels[0] }
  }).sort((a, b) => (a.focus ? toneRank[a.focus.state.tone] : 9) - (b.focus ? toneRank[b.focus.state.tone] : 9)
    || a.profile.name.localeCompare(b.profile.name))
}
