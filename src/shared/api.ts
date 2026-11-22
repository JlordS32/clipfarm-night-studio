import type { ZodType } from 'zod'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`ClipFarm returned HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

async function requestJson<T>(url: string, schema: ZodType<T>, options: RequestInit) {
  const response = await fetch(url, { ...options, cache: 'no-store' })
  if (!response.ok) throw new ApiError(response.status)
  const body: unknown = await response.json()
  return schema.parse(body)
}

export function readJson<T>(url: string, schema: ZodType<T>, signal?: AbortSignal) {
  return requestJson(url, schema, { signal })
}

export function postJson<T>(url: string, schema: ZodType<T>, payload?: unknown, key?: string) {
  const headers = new Headers()
  if (payload !== undefined) headers.set('Content-Type', 'application/json')
  if (key) headers.set('Idempotency-Key', key)
  return requestJson(url, schema, { method: 'POST', headers, body: JSON.stringify(payload) })
}

export function deleteJson<T>(url: string, schema: ZodType<T>) {
  return requestJson(url, schema, { method: 'DELETE' })
}

export function apiErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Check CLIPFARM_API_TOKEN in .env.local, then restart Night Studio.'
    if (error.status === 404) return 'This item is no longer available.'
    if (error.status === 405) return 'The dev server (npm run dev) is read-only. Set CLIPFARM_DEV_COMMANDS=1 in .env.local and restart it, or use npm start.'
    if (error.status === 409) return 'The backend rejected the command in its current state. Refresh and check its status.'
    if (error.status === 422) return 'The backend rejected one or more fields. Check your inputs.'
  }
  return 'ClipFarm could not confirm the result. Check that the local backend is running.'
}
