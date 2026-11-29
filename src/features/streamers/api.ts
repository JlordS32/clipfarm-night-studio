import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { liveRefreshMs } from '../../shared/change-stream'
import { deleteJson, postJson, readJson } from '../../shared/api'

const streamersPath = '/v1/streamers'
const identifier = z.string().min(1)
const maybeText = z.string().nullish()
const time = z.string()
export const profileQueryParam = 'profile_id'
export const maximumNameLength = 200
export const maximumNotesLength = 2000

const profile = z.object({
  id: identifier,
  name: z.string(),
  notes: maybeText,
  provider: z.enum(['youtube', 'twitch']).nullish(),
  channel_id: maybeText,
  handle: maybeText,
  avatar_url: maybeText,
  has_custom_avatar: z.boolean().optional(),
  created_at: time,
  updated_at: time,
})
const profileSummary = profile.extend({
  recording_count: z.number(),
  clip_count: z.number(),
  watch_count: z.number(),
  channel_count: z.number().optional(),
})
const linkedChannel = z.object({
  id: identifier,
  provider: z.enum(['youtube', 'twitch']),
  channel_id: z.string(),
  handle: maybeText,
  name: maybeText,
  avatar_url: maybeText,
  url: z.url(),
})
const profileDetail = profileSummary.extend({
  channels: z.array(linkedChannel).default([]),
  watches: z.array(z.object({
    id: identifier,
    provider: z.string(),
    channel_id: z.string(),
    enabled: z.boolean(),
    candidate_enabled: z.boolean(),
  })),
  recordings: z.array(z.object({
    id: identifier,
    url: z.string(),
    name: maybeText,
    creator: maybeText,
    state: z.string(),
    created_at: time,
  })),
})

export type StreamerSummary = z.infer<typeof profileSummary>
export type StreamerDetail = z.infer<typeof profileDetail>
export type LinkedChannel = z.infer<typeof linkedChannel>

function profileUrl(id: string) {
  return `${streamersPath}/${encodeURIComponent(id)}`
}

export const streamersQuery = queryOptions({
  queryKey: ['streamers', 'list'],
  queryFn: ({ signal }) => readJson(streamersPath, z.array(profileSummary), signal),
  refetchInterval: liveRefreshMs,
})

export function streamerQuery(id: string) {
  return queryOptions({
    queryKey: ['streamers', 'detail', id],
    queryFn: ({ signal }) => readJson(profileUrl(id), profileDetail, signal),
    refetchInterval: liveRefreshMs,
  })
}

export function updateStreamer(id: string, changes: { name?: string; notes?: string | null }) {
  return postJson(profileUrl(id), profile, changes)
}

export function createStreamer(url: string, name?: string) {
  return postJson(streamersPath, profileSummary, { url, name })
}

export function mergeStreamers(sourceId: string, targetId: string) {
  return postJson(`${streamersPath}/merge`, profile, { source_id: sourceId, target_id: targetId })
}

export function linkStreamerChannel(id: string, url: string, replaceId?: string) {
  return postJson(`${profileUrl(id)}/channels`, profile, { url, replace_id: replaceId })
}

export function unlinkStreamerChannel(id: string, channelId: string) {
  return deleteJson(`${profileUrl(id)}/channels/${encodeURIComponent(channelId)}`, profile)
}

export function setStreamerAvatar(id: string, avatar: string | null) {
  return postJson(`${profileUrl(id)}/avatar`, profile, { avatar })
}

export function setRecordingStreamer(scanId: string, profileId: string | null) {
  return postJson(
    `/v1/scans/${encodeURIComponent(scanId)}/streamer`,
    z.object({ id: identifier, profile_id: maybeText }),
    { profile_id: profileId },
  )
}
