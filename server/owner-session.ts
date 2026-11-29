import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { localHost } from './gateway.ts'

const cookieName = 'clipfarm_session'
const endpoint = '/sign-in'
const maximumBodyBytes = 16_384
const maximumDestinationLength = 4096
const tokenBytes = 24
const codePattern = /^[A-Za-z0-9_-]{32}$/
const faviconPath = '/favicon.svg'
// Where each platform's sign-in returns.
const oauthCallbackPath = /^\/oauth\/(?:youtube|tiktok|meta)\/callback$/
const workspacePath = /^\/(?:dashboard|activity|archive|publishing|jobs|gallery|review|oauth\/(?:youtube|tiktok|meta)\/callback|(?:clips|runs|recordings|streamers|layouts)(?:\/[a-zA-Z0-9_-]+)?|settings(?:\/[a-zA-Z0-9_-]+){0,2})?\/?$/
const htmlAttributeEscapes: Record<string, string> = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }
const escapeAttribute = (value: string) => value.replace(/[&"<>]/g, character => htmlAttributeEscapes[character])
// Reloads the same address from this origin: the browser then sends the session cookie it held back on the
// cross-site arrival from Google.
const bouncePage = (destination: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${escapeAttribute(destination)}"><title>ClipFarm</title></head><body></body></html>`
const signInPage = (destination: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ClipFarm</title><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>body{color-scheme:dark;background:#09090b;color:#fafafa;font:16px system-ui;margin:10vh auto;padding:0 1rem;max-width:30rem}label,input,button{display:block;margin-top:1rem}input,button{padding:.6rem;font:inherit}input{box-sizing:border-box;width:100%}button{background:#fff;color:#09090b;border:0;border-radius:4px}button:hover{background:#e4e4e7}</style></head>
<body><main><h1>ClipFarm Night Studio</h1><p>Enter the sign-in code shown in the Night Studio terminal.</p>
<form action="/sign-in" method="post"><input type="hidden" name="destination" value="${escapeAttribute(destination)}"><label for="code">Sign-in code</label><input id="code" name="code" type="password" required autofocus autocomplete="off"><button type="submit">Sign in</button></form></main></body></html>`

function destination(target: string | null, origin: string) {
  if (!target?.startsWith('/') || target.startsWith('//') || target.includes('\\') ||
    target.length > maximumDestinationLength || [...target].some(character => character < ' ' || character === '\x7f')) return '/'
  const url = URL.parse(target, origin)
  if (!url || url.origin !== origin || !workspacePath.test(url.pathname)) return '/'
  return url.pathname + url.search
}

export function newSignInCode() {
  return randomBytes(tokenBytes).toString('base64url')
}

export function ownerSession(port: number, code: string) {
  const origin = `http://${localHost}:${port}`
  const session = newSignInCode()
  let codeUsed = false

  function authenticated(request: IncomingMessage) {
    return request.headers.cookie?.split(';').some((pair) => pair.trim() === `${cookieName}=${session}`) ?? false
  }

  return (request: IncomingMessage, response: ServerResponse, next: () => void) => {
    const path = (request.url ?? '/').split('?')[0]
    if (path === endpoint && request.method === 'POST') {
      if (request.headers.origin !== origin || codeUsed) {
        response.writeHead(403, { 'Cache-Control': 'no-store' }).end('Sign-in rejected. Restart Night Studio to get a new code.')
        return
      }
      let body = ''
      request.setEncoding('utf8')
      request.on('error', () => response.destroy())
      request.on('data', (chunk: string) => {
        if (response.writableEnded) return
        body += chunk
        if (Buffer.byteLength(body) > maximumBodyBytes) response.writeHead(413).end()
      })
      request.on('end', () => {
        if (response.writableEnded) return
        const fields = new URLSearchParams(body)
        const submitted = fields.get('code') ?? ''
        if (codeUsed || !codePattern.test(submitted) || !timingSafeEqual(Buffer.from(submitted), Buffer.from(code))) {
          response.writeHead(403, { 'Cache-Control': 'no-store' }).end('Sign-in rejected. Check the code and try again.')
          return
        }
        codeUsed = true
        response.writeHead(303, {
          Location: destination(fields.get('destination'), origin),
          'Set-Cookie': `${cookieName}=${session}; HttpOnly; SameSite=Strict; Path=/`,
          'Cache-Control': 'no-store',
        }).end()
      })
      return
    }

    // The tab icon carries nothing private, and the sign-in page shows it before there is a session.
    if (authenticated(request) || (request.method === 'GET' && path === faviconPath)) {
      next()
      return
    }
    // A SameSite=Strict cookie is not sent when a platform redirects here, so the first arrival is reloaded once from
    // this origin instead of asking to sign in again.
    if (request.method === 'GET' && oauthCallbackPath.test(path) && request.headers['sec-fetch-site'] === 'cross-site') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        'Referrer-Policy': 'no-referrer',
      }).end(bouncePage(destination(request.url ?? null, origin)))
      return
    }
    if (request.method === 'GET' && !path.startsWith('/v1/') && !path.startsWith('/health/')) {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Referrer-Policy': 'same-origin',
      }).end(signInPage(destination(request.url ?? null, origin)))
      return
    }
    response.writeHead(401, { 'Cache-Control': 'no-store' }).end()
  }
}
