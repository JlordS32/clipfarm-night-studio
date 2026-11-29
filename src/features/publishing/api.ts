import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postJson, readJson } from '../../shared/api'

const channelsPath = '/v1/publishing/channels'
export const callbackPath = '/oauth/youtube/callback'
// While an upload is moving, its progress is read this often; settled ones are left alone.
const activeRefreshMs = 3_000

export const visibilities = ['private', 'unlisted', 'public'] as const
export type Visibility = typeof visibilities[number]
export type ClientMode = 'clipfarm' | 'own'

const channelDefaults = z.object({
  visibility: z.enum(visibilities).catch('private'),
  description_template: z.string().catch('{title}'),
  tags: z.array(z.string()).catch([]),
})
const channel = z.object({
  id: z.number(),
  channel_id: z.string(),
  title: z.string(),
  avatar_url: z.string().nullable(),
  client_mode: z.enum(['clipfarm', 'own']),
  state: z.enum(['connected', 'reconnect_required', 'disconnected']),
  paused_until: z.string().nullable(),
  defaults: z.preprocess((value) => value ?? {}, channelDefaults.partial()),
  profile_ids: z.array(z.string()).optional(),
  uploads_today: z.number().optional(),
  project_uploads_today: z.number().optional(),
  connected_at: z.string(),
  sign_in_expires_at: z.string().nullish(),
  auto_publish_since: z.string().nullish(),
})
const overview = z.object({
  clients: z.object({ clipfarm: z.boolean(), own: z.boolean() }),
  daily_cap: z.number(),
  resets_at: z.string(),
  channels: z.array(channel),
  unconfirmed: z.array(z.object({ id: z.number(), run_id: z.string(), title: z.string().nullable(), channel_title: z.string() })).optional(),
})
export type Channel = z.infer<typeof channel>
export type ChannelDefaults = z.infer<typeof channelDefaults>
export type PublishingOverview = z.infer<typeof overview>

export const publicationStates = ['queued', 'uploading', 'processing', 'published', 'failed', 'cancelled', 'unconfirmed'] as const
export type PublicationState = typeof publicationStates[number]
const metadata = z.object({
  title: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  visibility: z.enum(visibilities),
})
export type VideoMetadata = z.infer<typeof metadata>
const publication = z.object({
  id: z.number(),
  run_id: z.string(),
  revision_id: z.number(),
  channel_id: z.number(),
  metadata: metadata.partial().passthrough(),
  state: z.enum(publicationStates),
  size_bytes: z.number().nullable(),
  bytes_sent: z.number(),
  video_id: z.string().nullable(),
  applied_privacy: z.string().nullable(),
  private_locked: z.boolean(),
  error_message: z.string().nullable(),
  published_at: z.string().nullable(),
  scheduled_for: z.string().nullish(),
  created_at: z.string(),
  channel_title: z.string().optional(),
  channel_avatar_url: z.string().nullable().optional(),
})
export type Publication = z.infer<typeof publication>
const draft = z.object({
  run_id: z.string(),
  revision_id: z.number(),
  suggested_channel_id: z.number().nullable(),
  attribution: z.string(),
  drafts: z.array(z.object({ channel_id: z.number(), metadata })),
  channel_ids_used: z.array(z.number()),
})
export type PublishDraft = z.infer<typeof draft>
const queued = z.object({ queued: z.array(publication), refused: z.array(z.object({ run_id: z.string(), reason: z.string() })) })

export const activePublicationStates = new Set<PublicationState>(['queued', 'uploading', 'processing'])

export const publishingQuery = queryOptions({
  queryKey: ['publishing'],
  queryFn: ({ signal }) => readJson(channelsPath, overview, signal),
})

export const publishDraftQuery = (runId: string) => queryOptions({
  queryKey: ['publishing', 'draft', runId],
  queryFn: ({ signal }) => readJson(`/v1/clips/${encodeURIComponent(runId)}/publish-draft`, draft, signal),
})

export const publicationsQuery = (runId: string) => queryOptions({
  queryKey: ['publishing', 'clip', runId],
  queryFn: ({ signal }) => readJson(`/v1/clips/${encodeURIComponent(runId)}/publications`, z.array(publication), signal),
  refetchInterval: (query) => query.state.data?.some((item) => activePublicationStates.has(item.state)) ? activeRefreshMs : false,
})

// Google sends the sign-in back to this same Night Studio, so the address must be the one in the browser.
export function callbackAddress() {
  return `${window.location.origin}${callbackPath}`
}

export function startConnect(clientMode: ClientMode) {
  return postJson('/v1/publishing/youtube/connect', z.object({ url: z.string().url() }),
    { client_mode: clientMode, redirect_uri: callbackAddress() })
}

export function finishConnect(code: string, state: string) {
  return postJson('/v1/publishing/youtube/callback', channel, { code, state })
}

export function updateChannel(id: number, change: { defaults?: ChannelDefaults; profile_ids?: string[]; auto_publish?: boolean }) {
  return postJson(`${channelsPath}/${id}`, channel, change)
}

export function disconnectChannel(id: number) {
  return deleteJson(`${channelsPath}/${id}`, channel)
}

export type PublicationItem = { run_id: string; revision_id: number; channel_id: number; metadata: VideoMetadata; publish_at?: string }

export function queuePublications(items: PublicationItem[], key: string, allowOtherChannel = false) {
  return postJson('/v1/publications', queued, { idempotency_key: key, allow_other_channel: allowOtherChannel, items })
}

export function retryPublication(id: number) {
  return postJson(`/v1/publications/${id}/retry`, publication)
}

// A queued upload's new time, or null to send it as soon as possible.
export function schedulePublication(id: number, publishAt: string | null) {
  return postJson(`/v1/publications/${id}/schedule`, publication, { publish_at: publishAt })
}

export function cancelPublication(id: number) {
  return postJson(`/v1/publications/${id}/cancel`, publication)
}

export function confirmPublication(id: number, published: boolean, videoUrl?: string) {
  return postJson(`/v1/publications/${id}/confirm`, publication, { published, video_url: videoUrl || null })
}
