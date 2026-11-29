import { request as connect } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const localHost = '127.0.0.1'
export const backendOrigin = `http://${localHost}:8000`
const minimumTokenLength = 32
const identifier = '[a-zA-Z0-9_-]+'
const route = (path: string) => new RegExp(`^${path}$`)
const editorialProvidersPath = '/v1/editorial/providers'
const modelProbePath = '/v1/editorial/probe'
const providerUsagePath = route(`${editorialProvidersPath}/(?:codex|claude)/usage`)
const clipClearPath = route('/v1/storage/clips/clear')
const reads = [
  route(editorialProvidersPath),
  providerUsagePath,
  clipClearPath,
  route('/v1/(?:clips|jobs|events|events/stream|scans|watches|streamers|settings|processes|storage|quality|analytics/overview|layouts|agent/status|live/status)'),
  route(`/v1/(?:clips|jobs|scans|streamers|layouts)/${identifier}`),
  route(`/v1/layouts/fonts/${identifier}`),
  route(`/v1/scans/${identifier}/poster`),
  route('/v1/secrets'),
  route('/v1/editorial/api-usage'),
  route(`/v1/clips/${identifier}/(?:edits|publish-draft|publications)`),
  route('/v1/publishing/channels'),
  route('/v1/publications(?:/counts)?'),
  route('/v1/archive'),
  route('/v1/automations'),
  route('/v1/artifacts/[a-f0-9]{64}'),
  route('/health/(?:live|ready)'),
]
const commands = [
  clipClearPath,
  route(`${editorialProvidersPath}/(?:codex|claude)/(?:check|profile)`),
  route('/v1/(?:imports|scans|watches|settings|layouts|layouts/preview|operations/resume-account|operations/move-waiting-runs)'),
  route(`/v1/layouts/${identifier}`),
  route('/v1/streamers(?:/merge)?'),
  route(`/v1/secrets/${identifier}`),
  route(`/v1/secrets/${identifier}/check`),
  route(`/v1/editorial/api-usage/${identifier}/limit`),
  route(modelProbePath),
  route(`/v1/streamers/${identifier}`),
  route(`/v1/streamers/${identifier}/(?:channels|avatar)`),
  route(`/v1/clips/${identifier}/(?:reviews|edits)`),
  route(`/v1/jobs/${identifier}/(?:retry|cancel|recover-pass)`),
  route(`/v1/scans/${identifier}/(?:picks|cancel|rescan|name|webcam|layout|streamer)`),
  route(`/v1/watches/${identifier}/state`),
  route('/v1/publishing/(?:youtube|tiktok|meta)/(?:connect|callback)'),
  route('/v1/publishing/channels/[0-9]+'),
  route('/v1/publications'),
  route('/v1/archive(?:/rejected|/restore)?'),
  route('/v1/publications/[0-9]+/(?:retry|cancel|confirm|schedule)'),
  route('/v1/automations/rules(?:/order)?'),
  route(`/v1/automations/(?:rules|profiles)/${identifier}`),
]
const deletions = [
  route(`/v1/(?:clips|jobs|scans|layouts)/${identifier}`),
  route(`/v1/streamers/${identifier}/channels/${identifier}`),
  route(`/v1/secrets/${identifier}`),
  route('/v1/publishing/channels/[0-9]+'),
  route(`/v1/layouts/fonts/${identifier}`),
  route(`/v1/automations/rules/${identifier}`),
]
const forwardedHeaders = ['content-type', 'content-length', 'range', 'if-range', 'idempotency-key', 'last-event-id']
const returnedHeaders = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition', 'location', 'x-accel-buffering']
// Idle socket limit; the change stream stays inside it with a heartbeat about every 15 seconds.
const upstreamTimeoutMs = 30_000
const channelLookupTimeoutMs = 105_000
const providerLookupTimeoutMs = 40_000
// The paid model test waits for one full editorial call, which the backend allows three minutes.
const modelProbeTimeoutMs = 200_000
const channelLookupPath = route(`/v1/streamers(?:/${identifier}/channels)?`)
const noted = new Map<string, number>()
const noteAfterMs = 60_000

// Paths carry IDs, so the remembered keys are forgotten in bulk rather than growing for the life of the server.
const maximumNoted = 500

function noteUpstream(key: string, line: string) {
  const now = Date.now()
  if (now - (noted.get(key) ?? 0) < noteAfterMs) return
  if (noted.size >= maximumNoted) noted.clear()
  noted.set(key, now)
  console.warn(line)
}

export function gateway({
  port, token, upstream = backendOrigin, allowCommands = true,
}: { port: number; token: string | undefined; upstream?: string; allowCommands?: boolean }) {
  const authority = `${localHost}:${port}`
  const origin = `http://${authority}`

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const rawPath = request.url ?? ''
    const path = rawPath.split('?')[0]
    if (request.headers.host !== authority) {
      response.writeHead(403).end()
      return
    }
    if (!path.startsWith('/v1/') && !path.startsWith('/health/')) {
      next()
      return
    }
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    response.setHeader('Cache-Control', 'no-store')

    const write = request.method === 'POST' || request.method === 'DELETE'
    const { origin: source, 'sec-fetch-site': site } = request.headers
    if ((source && source !== origin) || (site && site !== 'same-origin' && site !== 'none') ||
        (write && source !== origin)) {
      response.writeHead(403).end()
      return
    }
    if (write && !allowCommands) {
      response.writeHead(405).end()
      return
    }
    const allowed = request.method === 'DELETE' ? deletions : write ? commands : reads
    if (!allowed.some((pattern) => pattern.test(path)) || (!write && request.method !== 'GET')) {
      response.writeHead(404).end()
      return
    }

    const headers: Record<string, string> = {}
    for (const name of forwardedHeaders) {
      const value = request.headers[name]
      if (typeof value === 'string') headers[name] = value
    }
    if (path.startsWith('/v1/')) {
      if (!token || token.length < minimumTokenLength || !/^[!-~]+$/.test(token)) {
        response.writeHead(401).end()
        return
      }
      headers.authorization = `Bearer ${token}`
    }

    const upstreamRequest = connect(new URL(rawPath, upstream), {
      method: request.method,
      headers,
      timeout: channelLookupPath.test(path) ? channelLookupTimeoutMs
        : path === modelProbePath ? modelProbeTimeoutMs
        : path === editorialProvidersPath || providerUsagePath.test(path) ? providerLookupTimeoutMs : upstreamTimeoutMs,
    }, (upstreamResponse) => {
      const status = upstreamResponse.statusCode ?? 502
      if (status >= 400) {
        noteUpstream(
          `${request.method} ${path} ${status}`,
          `Night Studio ${request.method} ${path} -> ${status}`,
        )
      }
      for (const name of returnedHeaders) {
        const value = upstreamResponse.headers[name]
        if (value !== undefined) response.setHeader(name, value)
      }
      response.writeHead(status)
      upstreamResponse.on('error', () => response.destroy())
      upstreamResponse.pipe(response)
    })
    upstreamRequest.on('timeout', () => {
      noteUpstream(`${request.method} ${path} timeout`, `Night Studio ${request.method} ${path} timed out`)
      upstreamRequest.destroy()
    })
    upstreamRequest.on('error', (error: NodeJS.ErrnoException) => {
      const cause = error.code ?? error.message
      noteUpstream(`${request.method} ${path} down`, `Night Studio ${request.method} ${path} failed: ${cause}`)
      if (response.headersSent) response.destroy()
      else response.writeHead(502).end()
    })
    response.on('close', () => upstreamRequest.destroy())
    request.pipe(upstreamRequest)
  }
}
