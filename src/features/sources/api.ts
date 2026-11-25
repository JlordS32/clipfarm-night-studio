import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'
import { modelIdentifier } from '../../shared/model-identifier'

const watchesPath = '/v1/watches'
const statusPath = '/v1/live/status'
const maybeText = z.string().nullish()
const provider = z.enum(['youtube', 'twitch'])
export const watchTuning = {
  online_poll_seconds: { label: 'Live poll interval (seconds)', min: 5, max: 3600, value: 60 },
  offline_confirmations: { label: 'Offline confirmations', min: 1, max: 10, value: 2 },
  transition_grace_seconds: { label: 'Transition grace (seconds)', min: 0, max: 3600, value: 120 },
  stale_after_seconds: { label: 'Observation expires after (seconds)', min: 10, max: 7200, value: 180 },
} as const

const tuningNumber = (key: keyof typeof watchTuning) => z.number().int().min(watchTuning[key].min).max(watchTuning[key].max)
const config = z.object({
  provider, channel_id: z.string().trim(),
  creator: z.string().trim().min(1, 'Enter a creator name.').max(200),
  model: z.string().trim().regex(modelIdentifier, 'Enter a valid model identifier.'),
  enabled: z.boolean(), candidate_enabled: z.boolean(),
  allowed_categories: z.array(z.string().trim().min(1).max(200)).max(20),
  online_poll_seconds: tuningNumber('online_poll_seconds'),
  offline_confirmations: tuningNumber('offline_confirmations'),
  transition_grace_seconds: tuningNumber('transition_grace_seconds'),
  stale_after_seconds: tuningNumber('stale_after_seconds'),
}).refine(({ provider, channel_id }) => provider === 'youtube'
  ? /^(?:UC[A-Za-z0-9_-]{22}|@[A-Za-z0-9_.-]{1,100})$/.test(channel_id)
  : /^[a-z0-9_]{1,25}$/.test(channel_id), 'Enter a YouTube channel ID or handle, or a lowercase Twitch login.')

const watch = z.object({
  id: z.string(), provider, channel_id: z.string(), config, enabled: z.boolean(), candidate_enabled: z.boolean(),
  observed_state: z.string(), last_success_at: maybeText, observed_at: maybeText, stale: z.boolean(),
  capture_intent: z.boolean(), intent_reason: maybeText, original_url: maybeText,
})
const session = z.object({
  id: z.string(), watch_id: z.string(), creator: z.string(), state: z.string(),
  reason: maybeText, lease_until: maybeText, original_url: maybeText,
  capture: z.object({ segments: z.object({ count: z.number(), bytes: z.number(), latest_ms: z.number().nullable() }) }),
  detector: z.object({ epoch: z.number(), through_ms: z.number(), last_issue: maybeText }).nullable(),
  epoch: z.number(),
})
const live = z.object({
  capacity: z.object({ recorder_slots: z.number(), node_slots: z.number() }),
  capture_policy: z.object({ segment_seconds: z.number() }),
  observer: z.object({ active: z.boolean(), updated_at: maybeText }),
  sessions: z.array(session),
  chat_capability: z.string(),
})

export type WatchConfig = z.infer<typeof config>
export type Watch = z.infer<typeof watch>
export type CaptureSession = z.infer<typeof session>
export type WatchScope = 'capture' | 'candidates'
export const watchConfig = config

export const watchesQuery = queryOptions({
  queryKey: ['sources', 'watches'],
  queryFn: ({ signal }) => readJson(watchesPath, z.array(watch), signal),
  refetchInterval: statusRefreshMs,
})

export const liveQuery = queryOptions({
  queryKey: ['sources', 'live'],
  queryFn: ({ signal }) => readJson(statusPath, live, signal),
  refetchInterval: statusRefreshMs,
})

export function saveWatch(body: WatchConfig) {
  return postJson(watchesPath, z.object({ id: z.string() }), body)
}

export function changeWatch(id: string, scope: WatchScope, enabled: boolean) {
  return postJson(`${watchesPath}/${encodeURIComponent(id)}/state`, z.object({ id: z.string() }), { enabled, scope })
}
