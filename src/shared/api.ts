import type { ZodType } from 'zod'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`ClipFarm returned HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function readJson<T>(url: string, schema: ZodType<T>, signal: AbortSignal) {
  const response = await fetch(url, { signal, cache: 'no-store' })
  if (!response.ok) throw new ApiError(response.status)
  const body: unknown = await response.json()
  return schema.parse(body)
}

export function apiErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Check CLIPFARM_API_TOKEN in .env.local, then restart the dev server.'
    if (error.status === 404) return 'This item is no longer available.'
  }
  return 'Could not read ClipFarm. Check that the local backend is running, then try again.'
}
