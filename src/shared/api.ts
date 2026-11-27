import { ZodError, type ZodType } from 'zod'
import { friendlyReason } from './error-messages'

// Status 0 marks a request that never got an HTTP answer (backend or Night Studio unreachable).
const unreachable = 0
const maximumDetailLength = 300

export class ApiError extends Error {
  readonly status: number
  readonly detail?: string
  readonly request?: string
  // From Retry-After on a 429: how long the backend asked us to wait.
  readonly retryAfterMs?: number

  constructor(status: number, detail?: string, request?: string, retryAfterMs?: number) {
    super(status === unreachable ? 'ClipFarm could not be reached' : `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    this.request = request
    this.retryAfterMs = retryAfterMs
  }
}

const busyStatus = 429
const busyRetries = 3
const busyFallbackMs = 2_000

export function retryAfter(response: Response) {
  const seconds = Number(response.headers.get('Retry-After'))
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1_000 : undefined
}

// The backend answers 429 when a render or stream slot is taken; that is busy, not broken, so retry a few times.
export function retryWhenBusy(failureCount: number, error: unknown) {
  return error instanceof ApiError && error.status === busyStatus && failureCount < busyRetries
}

export function busyRetryDelay(_failureCount: number, error: unknown) {
  return error instanceof ApiError && error.retryAfterMs ? error.retryAfterMs : busyFallbackMs
}

// The backend answered with data this build cannot read, usually because the app and backend versions differ.
export class ContractError extends Error {
  readonly request: string

  constructor(request: string) {
    super('ClipFarm returned an unexpected response')
    this.name = 'ContractError'
    this.request = request
  }
}

// FastAPI errors carry `detail` as a sentence or a list of validation issues; keep the first readable line.
async function errorDetail(response: Response) {
  try {
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object' || !('detail' in body)) return undefined
    const { detail } = body
    const text = typeof detail === 'string' ? detail
      : Array.isArray(detail) && detail[0] && typeof detail[0] === 'object' && 'msg' in detail[0] ? String(detail[0].msg) : undefined
    return text && text !== 'Not Found' ? text.slice(0, maximumDetailLength) : undefined
  } catch {
    return undefined
  }
}

async function requestJson<T>(url: string, schema: ZodType<T>, options: RequestInit) {
  const request = `${options.method ?? 'GET'} ${url.split('?')[0]}`
  let response: Response
  try {
    response = await fetch(url, { ...options, cache: 'no-store' })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(unreachable, undefined, request)
  }
  if (!response.ok) throw new ApiError(response.status, await errorDetail(response), request, retryAfter(response))
  try {
    return schema.parse(await response.json())
  } catch (error) {
    if (error instanceof ZodError || error instanceof SyntaxError) throw new ContractError(request)
    throw error
  }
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

// A file sent as the raw request body, such as an uploaded font.
export function postFile<T>(url: string, schema: ZodType<T>, file: Blob) {
  return requestJson(url, schema, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file })
}

export function deleteJson<T>(url: string, schema: ZodType<T>) {
  return requestJson(url, schema, { method: 'DELETE' })
}

export type ErrorExplanation = { summary: string; hint: string; technical?: string }

export const connectionErrorSummary = 'Can’t reach ClipFarm right now.'

export function isConnectionError(error: unknown) {
  return error instanceof ApiError && (error.status === unreachable || error.status === 502 || error.status === 504)
}

// What went wrong in plain words and what to do next. Requests, addresses and internal reasons never reach the
// page: `technical` is only a short error code people can quote, and the full request goes to the console log.
export function explainError(error: unknown): ErrorExplanation {
  const technical = error instanceof ApiError && error.status !== unreachable ? `Error ${error.status}` : undefined
  const reason = (fallback: string) => error instanceof ApiError ? friendlyReason(error.detail) ?? fallback : fallback
  if (error instanceof ContractError) return {
    summary: 'Something didn’t load properly.', hint: 'Refresh the page. If it keeps happening, ClipFarm may need an update.' }
  if (!(error instanceof ApiError)) return { summary: 'Something went wrong.', hint: 'Refresh the page and try again.' }
  switch (true) {
    case isConnectionError(error): return {
      summary: connectionErrorSummary, hint: 'Check your connection. ClipFarm will keep trying.' }
    case error.status === 401: return {
      summary: 'Your session has ended.', hint: 'Refresh the page to sign in again.', technical }
    case error.status === 404: return {
      summary: 'We couldn’t find that.', hint: reason('It may have been deleted.'), technical }
    case error.status === 405: return {
      summary: 'Changes are turned off here.', hint: 'Open the full app to make changes.', technical }
    case error.status === 409: return {
      summary: 'That couldn’t be done right now.', hint: reason('It may have changed. Refresh and try again.'), technical }
    case error.status === 422: return {
      summary: 'Some details need fixing.', hint: reason('Check what you entered and try again.'), technical }
    case error.status === 429: return {
      summary: 'ClipFarm is busy.', hint: 'Try again in a moment.', technical }
    case error.status >= 500: return {
      summary: 'Something went wrong on our side.', hint: reason('Try again in a moment.'), technical }
    default: return { summary: 'That didn’t work.', hint: reason('Try again in a moment.'), technical }
  }
}

export function apiErrorMessage(error: unknown) {
  const { summary, hint } = explainError(error)
  return `${summary} ${hint}`
}
