import { ZodError, type ZodType } from 'zod'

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
    super(status === unreachable ? 'ClipFarm could not be reached' : `ClipFarm returned HTTP ${status}`)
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

export function deleteJson<T>(url: string, schema: ZodType<T>) {
  return requestJson(url, schema, { method: 'DELETE' })
}

export type ErrorExplanation = { summary: string; hint: string; technical?: string }

export const connectionErrorSummary = 'The ClipFarm backend is not responding.'

export function isConnectionError(error: unknown) {
  return error instanceof ApiError && (error.status === unreachable || error.status === 502 || error.status === 504)
}

// What went wrong in owner terms, what to do about it, and the request for anyone debugging.
export function explainError(error: unknown): ErrorExplanation {
  const technical = error instanceof ApiError
    ? [error.status === unreachable ? 'No response' : `HTTP ${error.status}`, error.request].filter(Boolean).join(' · ')
    : error instanceof ContractError ? `Unexpected response · ${error.request}` : undefined
  // The backend's own reason is more specific than any generic hint when it sends one.
  const withDetail = (hint: string) => error instanceof ApiError && error.detail
    ? (error.detail.endsWith('.') ? error.detail : `${error.detail}.`) : hint
  if (error instanceof ContractError) return {
    summary: 'The backend replied in a format this app does not expect.',
    hint: 'The app and backend are probably different versions. Update both, then restart clipfarm start and Night Studio.',
    technical,
  }
  if (!(error instanceof ApiError)) return { summary: 'Something went wrong in the app.', hint: 'Reload the page and try again.', technical: error instanceof Error ? error.message : undefined }
  switch (true) {
    case isConnectionError(error): return {
      summary: connectionErrorSummary, hint: 'Check that clipfarm start is running, then retry.', technical }
    case error.status === 401: return {
      summary: 'The backend refused the Night Studio token.', hint: 'Check CLIPFARM_API_TOKEN in .env.local, then restart Night Studio.', technical }
    case error.status === 404: return {
      summary: 'Not found.', hint: 'It may have been deleted. If everything shows this, the backend may be older than this app: restart clipfarm start.', technical }
    case error.status === 405: return {
      summary: 'The development server is read-only.', hint: 'Set CLIPFARM_DEV_COMMANDS=1 in .env.local and restart npm run dev, or use npm start.', technical }
    case error.status === 409: return {
      summary: 'The backend refused this in its current state.', hint: withDetail('Refresh to see its latest state, then try again.'), technical }
    case error.status === 422: return {
      summary: 'The backend rejected some of the input.', hint: withDetail('Check the fields and try again.'), technical }
    case error.status >= 500: return {
      summary: 'The backend hit an error.', hint: 'Check the clipfarm start terminal for details, then retry.', technical }
    default: return { summary: `The backend returned HTTP ${error.status}.`, hint: withDetail('Retry, or check the backend terminal.'), technical }
  }
}

// One-line form for toasts and inline command errors.
export function apiErrorMessage(error: unknown) {
  const { summary, hint } = explainError(error)
  return `${summary} ${hint}`
}
