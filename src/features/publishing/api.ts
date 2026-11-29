import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postJson, readJson } from '../../shared/api'

const channelsPath = '/v1/publishing/channels'
// Where each platform sends its sign-in back; one Meta sign-in brings Facebook Pages and their Instagram accounts.
export const providers = ['youtube', 'tiktok', 'facebook', 'instagram'] as const
export type Provider = typeof providers[number]
export type SignInProvider = 'youtube' | 'tiktok' | 'meta'
export const signInFor: Record<Provider, SignInProvider> = { youtube: 'youtube', tiktok: 'tiktok', facebook: 'meta', instagram: 'meta' }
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
  // Older backends knew only YouTube.
  provider: z.enum(providers).catch('youtube'),
  channel_id: z.string(),
  title: z.string(),
  avatar_url: z.string().nullable(),
  client_mode: z.enum(['clipfarm', 'own']),
  state: z.enum(['connected', 'reconnect_required', 'disconnected']),
  paused_until: z.string().nullable(),
  // quota_exceeded: the app's daily quota; channel_upload_limit: the platform's own limit on this channel.
  pause_reason: z.string().nullish(),
  defaults: z.preprocess((value) => value ?? {}, channelDefaults.partial()),
  profile_ids: z.array(z.string()).optional(),
  uploads_today: z.number().optional(),
  project_uploads_today: z.number().optional(),
  // Uploads started in the rolling 24 hours that YouTube's per-channel limit counts.
  uploads_last_24h: z.number().optional(),
  connected_at: z.string(),
  sign_in_expires_at: z.string().nullish(),
  auto_publish_since: z.string().nullish(),
})
const overview = z.object({
  clients: z.object({ clipfarm: z.boolean(), own: z.boolean() }),
  platforms: z.object({ tiktok: z.boolean(), meta: z.boolean() }).catch({ tiktok: false, meta: false }),
  daily_cap: z.number(),
  daily_caps: z.record(z.string(), z.number()).optional(),
  channel_caps: z.record(z.string(), z.number()).optional(),
  resets_at: z.string(),
  channels: z.array(channel),
  unconfirmed: z.array(z.object({ id: z.number(), run_id: z.string(), title: z.string().nullable(), channel_title: z.string(),
    channel_provider: z.enum(providers).catch('youtube').optional() })).optional(),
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
  channel_provider: z.enum(providers).catch('youtube').optional(),
  artifact_id: z.string(),
  // The clip's own title, on the list of every upload.
  clip_title: z.string().nullish(),
  // The post's own link on platforms whose links are not built from an ID.
  public_url: z.string().nullish(),
})
export type Publication = z.infer<typeof publication>
const draft = z.object({
  run_id: z.string(),
  revision_id: z.number(),
  suggested_channel_id: z.number().nullable(),
  attribution: z.string(),
  drafts: z.array(z.object({
    channel_id: z.number(),
    provider: z.enum(providers).catch('youtube').optional(),
    visibility_options: z.array(z.enum(visibilities)).optional(),
    metadata,
  })),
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

const publicationPage = 50

// Every upload across clips, newest first, a page at a time; refreshed while any of them is moving.
export const allPublicationsQuery = (states: PublicationState[] | undefined, provider: Provider | undefined) => infiniteQueryOptions({
  queryKey: ['publishing', 'all', states ?? 'all', provider ?? 'any'],
  queryFn: ({ signal, pageParam }) => {
    const query = new URLSearchParams({ limit: String(publicationPage) })
    for (const state of states ?? []) query.append('state', state)
    if (provider) query.set('provider', provider)
    if (pageParam) query.set('before', String(pageParam))
    return readJson(`/v1/publications?${query}`, z.array(publication), signal)
  },
  initialPageParam: 0,
  getNextPageParam: (page) => page.length === publicationPage ? page[page.length - 1].id : undefined,
  refetchInterval: (query) => query.state.data?.pages.flat().some((item) => activePublicationStates.has(item.state)) ? activeRefreshMs : false,
})

export const publicationCountsQuery = queryOptions({
  queryKey: ['publishing', 'counts'],
  queryFn: ({ signal }) => readJson('/v1/publications/counts', z.record(z.string(), z.number()), signal),
})

// The platform sends the sign-in back to this same Night Studio, so the address must be the one in the browser.
export function callbackAddress(provider: SignInProvider) {
  return `${window.location.origin}/oauth/${provider}/callback`
}

export function startConnect(provider: SignInProvider, clientMode: ClientMode) {
  return postJson(`/v1/publishing/${provider}/connect`, z.object({ url: z.string().url() }),
    { client_mode: clientMode, redirect_uri: callbackAddress(provider) })
}

export function finishConnect(provider: SignInProvider, code: string, state: string) {
  return postJson(`/v1/publishing/${provider}/callback`, z.object({ channels: z.array(channel) }), { code, state })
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
