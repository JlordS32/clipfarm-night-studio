import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gateway, localHost } from './gateway.ts'
import { ownerSession } from './owner-session.ts'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const indexPath = resolve(dist, 'index.html')
const assetTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.png': 'image/png',
}

// static-cdn.jtvnw.net serves Twitch posters and channel pictures; the backend redirects to the backend-allowed CDNs only.
// blob: is the layout editor's exact preview, which arrives as an image body and is shown from an object URL.
export const contentSecurityPolicy = "default-src 'self'; img-src 'self' data: blob: https://i.ytimg.com https://i9.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com https://static-cdn.jtvnw.net; frame-src https://www.youtube-nocookie.com https://player.twitch.tv; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"

// Vite names built assets by content hash, so a file under /assets/ never changes and can be cached for good.
const hashedAssetCache = 'public, max-age=31536000, immutable'

type ReleaseOptions = { port: number; token: string | undefined; code: string; upstream?: string }

export function nightStudioServer({ port, token, code, upstream }: ReleaseOptions) {
  if (!existsSync(indexPath)) throw new Error('Run npm run build before starting Night Studio.')
  const handleApi = gateway({ port, token, upstream })
  const session = ownerSession(port, code)
  const serveStatic = staticFiles(dist)

  return createServer((request, response) => {
    if (request.headers.host !== `${localHost}:${port}`) {
      response.writeHead(403).end()
      return
    }
    session(request, response, () => handleApi(request, response, () => serveStatic(request, response)))
  })
}

// Serves a built app folder: files by extension and type, and index.html for every app route.
export function staticFiles(directory: string) {
  const root = resolve(directory)
  const index = resolve(root, 'index.html')
  return (request: IncomingMessage, response: ServerResponse) => serveStatic(root, index, request, response)
}

function serveStatic(root: string, index: string, request: IncomingMessage, response: ServerResponse) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405).end()
    return
  }
  const url = (request.url ?? '/').split('?')[0]
  const file = extname(url) ? resolve(root, `.${url}`) : index
  const type = Object.hasOwn(assetTypes, extname(file)) ? assetTypes[extname(file)] : undefined
  if (!file.startsWith(root + sep) || !type) {
    response.writeHead(404).end()
    return
  }
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Content-Security-Policy', contentSecurityPolicy)
  void stat(file).then((info) => {
    if (!info.isFile()) {
      response.writeHead(404).end()
      return
    }
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'Cache-Control': url.startsWith('/assets/') ? hashedAssetCache : 'no-cache',
    })
    if (request.method === 'HEAD') response.end()
    else createReadStream(file).on('error', () => response.destroy()).pipe(response)
  }, () => response.writeHead(404).end())
}
