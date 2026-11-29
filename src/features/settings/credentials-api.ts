import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postJson, readJson } from '../../shared/api'

const secretsPath = '/v1/secrets'

export const keyStates = ['ready', 'uninitialized', 'locked', 'mismatched', 'unavailable'] as const

const credentialField = z.object({
  name: z.string(),
  label: z.string(),
  secret: z.boolean(),
  optional: z.boolean().optional(),
  empty: z.boolean().optional(),
  configured: z.boolean(),
  last_four: z.string().nullish(),
  value: z.string().optional(),
  updated_at: z.string().optional(),
})

const credentialGroup = z.object({
  group: z.string(),
  label: z.string(),
  configured: z.boolean(),
  fields: z.array(credentialField),
  managed: z.array(z.object({ name: z.string(), expires_at: z.string().nullable(), value: z.string().optional() })),
  checked_at: z.string().nullable(),
  check: z.object({ ok: z.boolean(), message: z.string() }).nullable(),
})

const credentials = z.object({
  key_state: z.enum(keyStates),
  key_message: z.string(),
  groups: z.array(credentialGroup),
})

export type CredentialGroup = z.infer<typeof credentialGroup>
export type Credentials = z.infer<typeof credentials>

export const credentialsQuery = queryOptions({
  queryKey: ['secrets'],
  queryFn: ({ signal }) => readJson(secretsPath, credentials, signal),
})

const groupPath = (group: string) => `${secretsPath}/${encodeURIComponent(group)}`

// The backend checks the values with the provider before storing anything, and never sends them back.
export function saveCredentials(group: string, values: Record<string, string>) {
  return postJson(groupPath(group), credentialGroup, { values })
}

export function checkCredentials(group: string) {
  return postJson(`${groupPath(group)}/check`, credentialGroup)
}

export function removeCredentials(group: string) {
  return deleteJson(groupPath(group), credentialGroup)
}

const apiUsagePath = '/v1/editorial/api-usage'
const providerUsage = z.object({
  group: z.string(),
  label: z.string(),
  calls: z.number(),
  input_tokens: z.number(),
  output_tokens: z.number(),
  cost_usd: z.number().nullable(),
  monthly_token_limit: z.number().nullable(),
})
const apiUsage = z.object({ providers: z.array(providerUsage) })
export type ProviderUsage = z.infer<typeof providerUsage>

export const apiUsageQuery = queryOptions({
  queryKey: ['api-usage'],
  queryFn: ({ signal }) => readJson(apiUsagePath, apiUsage, signal),
})

export function saveTokenLimit(group: string, monthlyTokens: number | null) {
  return postJson(`${apiUsagePath}/${encodeURIComponent(group)}/limit`, apiUsage, { monthly_tokens: monthlyTokens })
}

const probeResult = z.object({
  ok: z.boolean(),
  model: z.string(),
  message: z.string(),
  usage: z.record(z.string(), z.number()).nullish(),
})
export type ProbeResult = z.infer<typeof probeResult>

// Paid: one editorial call on a tiny sample moment.
export function probeModel(model: string) {
  return postJson('/v1/editorial/probe', probeResult, { model })
}

// A managed model list, such as the models a key's check found, as JSON in the summary.
export function managedModels(group: CredentialGroup, name: string): { id: string; label: string }[] {
  const raw = group.managed.find((item) => item.name === name)?.value
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return z.array(z.object({ id: z.string(), label: z.string() })).catch([]).parse(parsed)
  } catch {
    return []
  }
}

// Credential groups by where Settings shows them: provider keys under Keys, LLM API keys under Editorial.
export const editorialKeyGroups = ['anthropic', 'openai', 'openrouter', 'compatible'] as const
export const providerKeyGroups = ['twitch'] as const
// The keys of each publishing platform's app, shown inside that platform's row.
export const platformKeyGroups = { youtube: ['youtube'], tiktok: ['tiktok'], meta: ['meta'] } as const
