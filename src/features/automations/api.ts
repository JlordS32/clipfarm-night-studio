import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postJson, readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'

const automationsPath = '/v1/automations'
const rulesPath = `${automationsPath}/rules`
const maybeText = z.string().nullish()
const platform = z.enum(['youtube', 'twitch'])
export const clipModes = ['editor', 'deterministic', 'proposals'] as const
export const reviewModes = ['owner', 'editor'] as const
export const ruleLimits = { words: 20, wordLength: 100, nameLength: 80, clipsPerHour: { min: 1, max: 60 }, minutesLive: 1440 } as const

const conditions = z.object({
  platforms: z.array(platform).default([]),
  categories_include: z.array(z.string()).default([]),
  categories_exclude: z.array(z.string()).default([]),
  title_includes: z.array(z.string()).default([]),
  title_excludes: z.array(z.string()).default([]),
  days: z.array(z.number().int().min(0).max(6)).default([]),
  start_hour: z.number().int().nullable().default(null),
  end_hour: z.number().int().nullable().default(null),
  timezone: z.string().default('UTC'),
  min_viewers: z.number().int().nullable().default(null),
  min_minutes_live: z.number().int().nullable().default(null),
})
const actions = z.object({
  record: z.boolean().default(true),
  clip_mode: z.enum(clipModes).default('editor'),
  clips_per_hour: z.number().int().default(6),
  review: z.enum(reviewModes).default('owner'),
  publish_channel_ids: z.array(z.number().int()).default([]),
})
const rule = z.object({
  id: z.string(),
  name: z.string(),
  profile_id: z.string().nullable(),
  position: z.number(),
  enabled: z.boolean(),
  version: z.number(),
  conditions,
  actions,
  updated_at: z.string(),
})
const overview = z.object({ profiles: z.record(z.string(), z.boolean()), rules: z.array(rule) })

// The rule that decided to record, as the watch and its recording keep it.
const automation = z.object({ rule_id: z.string(), version: z.number(), name: z.string() }).nullish()
const watch = z.object({
  id: z.string(),
  provider: platform,
  channel_id: z.string(),
  profile_id: maybeText,
  enabled: z.boolean(),
  candidate_enabled: z.boolean(),
  observed_state: z.string(),
  observation: z.object({
    category: maybeText, title: maybeText, viewers: z.number().nullish(), started_at: maybeText, original_url: maybeText,
  }).partial().nullish(),
  stale: z.boolean(),
  capture_intent: z.boolean(),
  intent_reason: maybeText,
  original_url: maybeText,
  automation,
})
const session = z.object({
  id: z.string(),
  watch_id: z.string(),
  state: z.string(),
  reason: maybeText,
  automation,
  capture: z.object({ segments: z.object({ count: z.number(), latest_ms: z.number().nullable() }) }),
})
const live = z.object({
  capacity: z.object({ recorder_slots: z.number() }),
  sessions: z.array(session),
})

export type Conditions = z.infer<typeof conditions>
export type Actions = z.infer<typeof actions>
export type Rule = z.infer<typeof rule>
export type RuleInput = { name: string; profile_id: string | null; enabled: boolean; conditions: Conditions; actions: Actions }
export type AutomationOverview = z.infer<typeof overview>
export type AutomatedWatch = z.infer<typeof watch>
export type LiveSession = z.infer<typeof session>
export const blankConditions: Conditions = conditions.parse({})
export const blankActions: Actions = actions.parse({})

export const automationsQuery = queryOptions({
  queryKey: ['automations', 'overview'],
  queryFn: ({ signal }) => readJson(automationsPath, overview, signal),
})

export const automatedWatchesQuery = queryOptions({
  queryKey: ['automations', 'watches'],
  queryFn: ({ signal }) => readJson('/v1/watches', z.array(watch), signal),
  refetchInterval: statusRefreshMs,
})

export const liveSessionsQuery = queryOptions({
  queryKey: ['automations', 'live'],
  queryFn: ({ signal }) => readJson('/v1/live/status', live, signal),
  refetchInterval: statusRefreshMs,
})

export function setProfileAutomation(profileId: string, enabled: boolean) {
  return postJson(`${automationsPath}/profiles/${encodeURIComponent(profileId)}`, overview, { enabled })
}

export function saveRule(input: RuleInput, id?: string) {
  return postJson(id ? `${rulesPath}/${encodeURIComponent(id)}` : rulesPath, rule, input)
}

export function deleteRule(id: string) {
  return deleteJson(`${rulesPath}/${encodeURIComponent(id)}`, overview)
}

export function reorderRules(ruleIds: string[]) {
  return postJson(`${rulesPath}/order`, z.array(rule), { rule_ids: ruleIds })
}

export function changeWatch(id: string, scope: 'capture' | 'candidates', enabled: boolean) {
  return postJson(`/v1/watches/${encodeURIComponent(id)}/state`, z.object({ id: z.string() }), { enabled, scope })
}
