import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'

const providersPath = '/v1/editorial/providers'
const providerId = z.enum(['codex', 'claude'])
const credentialMode = z.enum(['shared', 'dedicated'])
const providerStatus = z.object({
  provider: providerId,
  credential_mode: credentialMode,
  cli_version: z.string().nullable(),
  pinned_cli_version: z.string(),
  version_matches: z.boolean(),
  signed_in: z.boolean().nullable(),
  plan_type: z.string().nullable(),
  checked_at: z.iso.datetime({ offset: true }),
  error_code: z.string().nullable(),
  runtimes: z.array(z.string()),
  admission: z.object({
    state: z.enum(['ready', 'waiting_quota', 'auth_required', 'blocked']),
  }).nullable(),
})
const providerList = z.object({ providers: z.array(providerStatus) })
const usage = z.object({
  credential_mode: credentialMode,
  windows: z.array(z.object({
    window: z.string(),
    label: z.string().optional(),
    used_percent: z.number().min(0).max(100),
    window_minutes: z.number().int().positive().nullable(),
    resets_at: z.iso.datetime({ offset: true }).nullable(),
  })).nullable(),
})

export type CredentialMode = z.infer<typeof credentialMode>
export type EditorialProvider = z.infer<typeof providerStatus>
export type UsageWindow = NonNullable<z.infer<typeof usage>['windows']>[number]
export const editorialProvidersQuery = queryOptions({
  queryKey: ['editorial-providers'],
  queryFn: ({ signal }) => readJson(providersPath, providerList, signal),
})

export function checkEditorialProvider(provider: EditorialProvider['provider']) {
  return postJson(`${providersPath}/${provider}/check`, providerStatus)
}

export function switchEditorialProfile(provider: EditorialProvider['provider'], mode: CredentialMode) {
  return postJson(`${providersPath}/${provider}/profile`, providerStatus, { credential_mode: mode })
}

export const providerUsageQuery = (provider: EditorialProvider['provider'], mode: CredentialMode) => queryOptions({
  queryKey: ['editorial-usage', provider, mode],
  queryFn: ({ signal }) => readJson(
    `${providersPath}/${provider}/usage?credential_mode=${mode}`, usage.extend({ credential_mode: z.literal(mode) }), signal,
  ),
  refetchOnWindowFocus: false,
})
