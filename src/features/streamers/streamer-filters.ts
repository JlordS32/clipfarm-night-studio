import type { StreamerSummary } from './api'

export const platformOptions = [
  { value: '', label: 'All platforms' }, { value: 'youtube', label: 'YouTube' },
  { value: 'twitch', label: 'Twitch' }, { value: 'none', label: 'No channel' },
] as const
export const activityOptions = [
  { value: '', label: 'Any activity' }, { value: 'clips', label: 'Has clips' },
  { value: 'watched', label: 'Watched' }, { value: 'idle', label: 'No recordings' },
] as const
export const streamerSortOptions = [
  { value: 'name', label: 'Name' }, { value: 'clips', label: 'Most clips' },
  { value: 'recordings', label: 'Most recordings' }, { value: 'updated', label: 'Recently updated' },
] as const

export type StreamerFilters = { q: string; platform: string; activity: string; sort: string }

export function readStreamerFilters(params: URLSearchParams): StreamerFilters {
  const known = (value: string | null, options: readonly { value: string }[]) =>
    options.some((option) => option.value === value) ? value ?? '' : ''
  return {
    q: params.get('q')?.trim() ?? '',
    platform: known(params.get('platform'), platformOptions),
    activity: known(params.get('activity'), activityOptions),
    sort: known(params.get('sort'), streamerSortOptions) || 'name',
  }
}

const byName = (a: StreamerSummary, b: StreamerSummary) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

// Profiles are few and already loaded, so search, filters and sort run in the browser as the owner types.
export function filterStreamers(streamers: StreamerSummary[], filters: StreamerFilters) {
  const needle = filters.q.toLocaleLowerCase()
  const matches = streamers.filter((streamer) => {
    if (needle && ![streamer.name, streamer.handle, streamer.channel_id, streamer.notes]
      .some((text) => text?.toLocaleLowerCase().includes(needle))) return false
    if (filters.platform === 'none' && streamer.provider) return false
    if ((filters.platform === 'youtube' || filters.platform === 'twitch') && streamer.provider !== filters.platform) return false
    if (filters.activity === 'clips' && streamer.clip_count === 0) return false
    if (filters.activity === 'watched' && streamer.watch_count === 0) return false
    if (filters.activity === 'idle' && streamer.recording_count > 0) return false
    return true
  })
  const order: Record<string, (a: StreamerSummary, b: StreamerSummary) => number> = {
    name: byName,
    clips: (a, b) => b.clip_count - a.clip_count || byName(a, b),
    recordings: (a, b) => b.recording_count - a.recording_count || byName(a, b),
    updated: (a, b) => b.updated_at.localeCompare(a.updated_at) || byName(a, b),
  }
  return matches.toSorted(order[filters.sort] ?? byName)
}
