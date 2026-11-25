import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, postJson, readJson } from '../../shared/api'

const secretsPath = '/v1/secrets'

export const keyStates = ['ready', 'uninitialized', 'locked', 'mismatched', 'unavailable'] as const

const credentialField = z.object({
  name: z.string(),
  label: z.string(),
  secret: z.boolean(),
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
  managed: z.array(z.object({ name: z.string(), expires_at: z.string().nullable() })),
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
