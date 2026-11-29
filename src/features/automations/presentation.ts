import type { Actions, AutomatedWatch, Conditions, LiveSession } from './api'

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

export type ChannelTone = 'recording' | 'live' | 'offline' | 'unknown' | 'stopped'

// What one channel is doing right now, and why when it is live but not recorded.
export function channelState(watch: AutomatedWatch, session?: LiveSession): { tone: ChannelTone; label: string; detail?: string } {
  if (!watch.enabled) return { tone: 'stopped', label: 'Stopped', detail: 'Not checked or recorded' }
  if (session && (session.state === 'recording' || session.state === 'pending')) {
    const rule = session.automation?.name
    const progress = session.state === 'pending' ? 'Waiting for a recorder slot' : capturedLabel(session.capture.segments.latest_ms)
    return { tone: 'recording', label: 'Recording', detail: [progress, rule && `by “${rule}”`].filter(Boolean).join(' · ') }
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
