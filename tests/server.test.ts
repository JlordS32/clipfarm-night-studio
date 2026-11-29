import { createServer, request as send, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { gateway } from '../server/gateway'
import { ownerSession } from '../server/owner-session'
import { contentSecurityPolicy, staticFiles } from '../server/night-studio-server'

type Handler = (request: IncomingMessage, response: ServerResponse, next: () => void) => void
type Reply = { status: number; headers: IncomingMessage['headers']; body: string }

const token = 'owner-token-for-the-gateway-tests-only'
const code = 'A'.repeat(32)

// Starts a local server whose handler is built once its port is known, since both the gateway and the sign-in
// check the request's host and origin against that port.
async function serve(build: (port: number) => Handler) {
  let handler: Handler = () => undefined
  const passed: string[] = []
  const server = createServer((request, response) => handler(request, response, () => {
    passed.push(request.url ?? '')
    response.writeHead(204).end()
  }))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  handler = build(port)
  return { port, passed, close: () => new Promise<void>((resolve) => server.close(() => resolve())) }
}

function call(port: number, path: string, options: { method?: string; headers?: Record<string, string>; body?: string } = {}) {
  return new Promise<Reply>((resolve, reject) => {
    const request = send({ host: '127.0.0.1', port, path, method: options.method ?? 'GET', headers: { host: `127.0.0.1:${port}`, ...options.headers } }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk: string) => { body += chunk })
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body }))
    })
    request.on('error', reject)
    request.end(options.body)
  })
}

describe('API gateway', () => {
  const received: { method?: string; url?: string; authorization?: string }[] = []
  let upstream: Awaited<ReturnType<typeof serve>>
  let front: Awaited<ReturnType<typeof serve>>
  let commandsOff: Awaited<ReturnType<typeof serve>>
  let noToken: Awaited<ReturnType<typeof serve>>

  beforeAll(async () => {
    upstream = await serve(() => (request, response) => {
      received.push({ method: request.method, url: request.url, authorization: request.headers.authorization })
      response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
    })
    const origin = `http://127.0.0.1:${upstream.port}`
    front = await serve((port) => gateway({ port, token, upstream: origin }))
    commandsOff = await serve((port) => gateway({ port, token, upstream: origin, allowCommands: false }))
    noToken = await serve((port) => gateway({ port, token: undefined, upstream: origin }))
  })
  afterAll(async () => { await Promise.all([upstream, front, commandsOff, noToken].map((server) => server.close())) })

  it('forwards allowed reads with the owner token', async () => {
    received.length = 0
    expect((await call(front.port, '/v1/jobs?limit=5')).status).toBe(200)
    expect(received).toEqual([{ method: 'GET', url: '/v1/jobs?limit=5', authorization: `Bearer ${token}` }])
  })

  it('forwards the key routes Night Studio uses', async () => {
    received.length = 0
    const headers = { origin: `http://127.0.0.1:${front.port}`, 'content-type': 'application/json' }
    await call(front.port, '/v1/secrets')
    await call(front.port, '/v1/secrets/twitch', { method: 'POST', headers, body: '{"values":{}}' })
    await call(front.port, '/v1/secrets/twitch/check', { method: 'POST', headers })
    await call(front.port, '/v1/secrets/twitch', { method: 'DELETE', headers })
    await call(front.port, '/v1/editorial/api-usage')
    await call(front.port, '/v1/layouts/fonts/anton')
    await call(front.port, '/v1/editorial/api-usage/openai/limit', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/editorial/probe', { method: 'POST', headers, body: '{}' })
    expect(received.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'GET /v1/secrets', 'POST /v1/secrets/twitch', 'POST /v1/secrets/twitch/check', 'DELETE /v1/secrets/twitch',
      'GET /v1/editorial/api-usage', 'GET /v1/layouts/fonts/anton', 'POST /v1/editorial/api-usage/openai/limit', 'POST /v1/editorial/probe',
    ])
  })

  it('forwards the publishing routes and nothing beside them', async () => {
    received.length = 0
    const headers = { origin: `http://127.0.0.1:${front.port}`, 'content-type': 'application/json' }
    await call(front.port, '/v1/publishing/channels')
    await call(front.port, '/v1/publishing/youtube/connect', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/publishing/youtube/callback', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/publishing/channels/3', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/publishing/channels/3', { method: 'DELETE', headers })
    await call(front.port, '/v1/clips/run-1/publish-draft')
    await call(front.port, '/v1/clips/run-1/publications')
    await call(front.port, '/v1/publications', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/publications/7/confirm', { method: 'POST', headers, body: '{}' })
    await call(front.port, '/v1/publications/7/schedule', { method: 'POST', headers, body: '{}' })
    expect(received.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'GET /v1/publishing/channels', 'POST /v1/publishing/youtube/connect', 'POST /v1/publishing/youtube/callback',
      'POST /v1/publishing/channels/3', 'DELETE /v1/publishing/channels/3', 'GET /v1/clips/run-1/publish-draft',
      'GET /v1/clips/run-1/publications', 'POST /v1/publications', 'POST /v1/publications/7/confirm', 'POST /v1/publications/7/schedule',
    ])
    for (const [method, path] of [['POST', '/v1/publishing/channels/abc'], ['POST', '/v1/publications/7/publish'], ['GET', '/v1/publishing/youtube/connect']]) {
      expect((await call(front.port, path, { method, headers })).status, `${method} ${path}`).toBe(404)
    }
  })

  it('forwards health checks without the token', async () => {
    received.length = 0
    await call(front.port, '/health/ready')
    expect(received[0]).toMatchObject({ url: '/health/ready', authorization: undefined })
  })

  it('refuses routes, methods and path tricks that are not allow-listed', async () => {
    received.length = 0
    const origin = { origin: `http://127.0.0.1:${front.port}` }
    const refused: [string, string, Record<string, string>?][] = [
      ['GET', '/v1/unknown'],
      ['GET', '/v1/jobs/../settings'],
      ['GET', '/v1/jobs/%2e%2e'],
      ['GET', '/v1/artifacts/not-a-digest'],
      ['PUT', '/v1/jobs', origin],
      ['DELETE', '/v1/settings', origin],
      ['POST', '/v1/jobs/run-1/approve', origin],
      ['GET', '/v1/secrets/twitch'],
      ['POST', '/v1/secrets', origin],
      ['POST', '/v1/secrets/twitch/reveal', origin],
    ]
    for (const [method, path, headers] of refused) {
      expect((await call(front.port, path, { method, headers })).status, `${method} ${path}`).toBe(404)
    }
    expect(received).toEqual([])
  })

  it('refuses commands from another origin, another site or another host', async () => {
    received.length = 0
    const path = '/v1/scans/scan-1/cancel'
    expect((await call(front.port, path, { method: 'POST' })).status).toBe(403)
    expect((await call(front.port, path, { method: 'POST', headers: { origin: 'http://evil.test' } })).status).toBe(403)
    expect((await call(front.port, '/v1/jobs', { headers: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403)
    expect((await call(front.port, '/v1/jobs', { headers: { host: 'evil.test' } })).status).toBe(403)
    expect(received).toEqual([])
    expect((await call(front.port, path, { method: 'POST', headers: { origin: `http://127.0.0.1:${front.port}` } })).status).toBe(200)
  })

  it('refuses commands when they are switched off, and every request without a usable token', async () => {
    const origin = { origin: `http://127.0.0.1:${commandsOff.port}` }
    expect((await call(commandsOff.port, '/v1/scans/scan-1/cancel', { method: 'POST', headers: origin })).status).toBe(405)
    expect((await call(noToken.port, '/v1/jobs')).status).toBe(401)
  })

  it('leaves non-API paths to the next handler', async () => {
    await call(front.port, '/recordings/abc')
    expect(front.passed).toContain('/recordings/abc')
  })
})

describe('owner sign-in', () => {
  async function signIn(destination: string, submitted = code) {
    const server = await serve((port) => ownerSession(port, code))
    try {
      const origin = `http://127.0.0.1:${server.port}`
      const body = new URLSearchParams({ code: submitted, destination }).toString()
      return await call(server.port, '/sign-in', { method: 'POST', body, headers: { origin, 'content-type': 'application/x-www-form-urlencoded' } })
    } finally {
      await server.close()
    }
  }

  it('sends to the sign-in page until signed in, and refuses API calls', async () => {
    const server = await serve((port) => ownerSession(port, code))
    const page = await call(server.port, '/recordings/abc?x=1')
    expect(page.status).toBe(200)
    expect(page.body).toContain('value="/recordings/abc?x=1"')
    expect((await call(server.port, '/v1/jobs')).status).toBe(401)
    expect(server.passed).toEqual([])
    await server.close()
  })

  it('serves the tab icon before sign-in, but nothing else', async () => {
    const server = await serve((port) => ownerSession(port, code))
    const page = await call(server.port, '/')
    expect(page.body).toContain('<title>ClipFarm</title>')
    expect(page.body).toContain('href="/favicon.svg"')
    await call(server.port, '/favicon.svg')
    expect(server.passed).toEqual(['/favicon.svg'])
    expect((await call(server.port, '/other.svg')).body).toContain('Sign-in code')
    expect((await call(server.port, '/favicon.svg', { method: 'POST' })).status).not.toBe(200)
    expect(server.passed).toEqual(['/favicon.svg'])
    await server.close()
  })

  it('signs in once with the right code and a strict session cookie', async () => {
    const server = await serve((port) => ownerSession(port, code))
    const origin = `http://127.0.0.1:${server.port}`
    const post = (submitted: string, from = origin) => call(server.port, '/sign-in', {
      method: 'POST', body: `code=${submitted}`, headers: { origin: from, 'content-type': 'application/x-www-form-urlencoded' },
    })
    expect((await post(code, 'http://evil.test')).status).toBe(403)
    expect((await post('B'.repeat(32))).status).toBe(403)
    const accepted = await post(code)
    expect(accepted.status).toBe(303)
    const cookie = String(accepted.headers['set-cookie'])
    expect(cookie).toMatch(/HttpOnly/)
    expect(cookie).toMatch(/SameSite=Strict/)
    expect((await post(code)).status).toBe(403)
    const session = cookie.split(';')[0]
    await call(server.port, '/v1/jobs', { headers: { cookie: session } })
    expect(server.passed).toEqual(['/v1/jobs'])
    await server.close()
  })

  it('reloads a YouTube sign-in that arrived from Google without the session cookie', async () => {
    const server = await serve((port) => ownerSession(port, code))
    const target = '/oauth/youtube/callback?code=abc&state=xyz'
    const arrival = await call(server.port, target, { headers: { 'sec-fetch-site': 'cross-site' } })
    expect(arrival.body).toContain('http-equiv="refresh"')
    expect(arrival.body).toContain('url=/oauth/youtube/callback?code=abc&amp;state=xyz')
    expect(arrival.body).not.toContain('Sign-in code')
    expect((await call(server.port, target, { headers: { 'sec-fetch-site': 'same-origin' } })).body).toContain('Sign-in code')
    expect(server.passed).toEqual([])
    await server.close()
  })

  it('returns only to workspace pages after signing in', async () => {
    const cases: [string, string][] = [
      ['/recordings/abc?x=1', '/recordings/abc?x=1'],
      ['/oauth/youtube/callback?code=a&state=b', '/oauth/youtube/callback?code=a&state=b'],
      ['/oauth/meta/callback?code=a&state=b', '/oauth/meta/callback?code=a&state=b'],
      ['/settings/clips/limits', '/settings/clips/limits'],
      ['//evil.test/recordings', '/'],
      ['https://evil.test/', '/'],
      ['/\\evil.test', '/'],
      ['/unknown-page', '/'],
      ['/recordings/a/b/c', '/'],
    ]
    for (const [target, expected] of cases) {
      expect((await signIn(target)).headers.location, target).toBe(expected)
    }
  })
})

describe('release server static files', () => {
  let folder: string
  let server: Awaited<ReturnType<typeof serve>>

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'night-studio-'))
    mkdirSync(join(folder, 'assets'))
    writeFileSync(join(folder, 'index.html'), '<!doctype html><title>Night Studio</title>')
    writeFileSync(join(folder, 'assets', 'app-1a2b.js'), 'console.log(1)')
    writeFileSync(join(folder, 'setup.exe'), 'binary')
    writeFileSync(join(tmpdir(), 'night-studio-secret.html'), 'secret')
    const serveStatic = staticFiles(folder)
    server = await serve(() => (request, response) => serveStatic(request, response))
  })
  afterAll(async () => {
    await server.close()
    rmSync(folder, { recursive: true, force: true })
  })

  it('serves the app for every page and revalidates it', async () => {
    for (const path of ['/', '/recordings/abc']) {
      const reply = await call(server.port, path)
      expect(reply.status).toBe(200)
      expect(reply.body).toContain('Night Studio')
      expect(reply.headers['cache-control']).toBe('no-cache')
      expect(reply.headers['content-security-policy']).toBe(contentSecurityPolicy)
    }
  })

  it('caches hashed assets for good', async () => {
    const reply = await call(server.port, '/assets/app-1a2b.js')
    expect(reply.headers['cache-control']).toBe('public, max-age=31536000, immutable')
    expect(reply.headers['content-type']).toContain('text/javascript')
  })

  it('refuses files outside the folder, unknown types and writes', async () => {
    expect((await call(server.port, '/../night-studio-secret.html')).status).toBe(404)
    expect((await call(server.port, '/setup.exe')).status).toBe(404)
    expect((await call(server.port, '/assets/missing.js')).status).toBe(404)
    expect((await call(server.port, '/', { method: 'POST' })).status).toBe(405)
  })
})
