import type { Plugin, ServerOptions } from 'vite'

const localHost = '127.0.0.1'
const frontendPort = 5173
const frontendAuthority = `${localHost}:${frontendPort}`
const frontendOrigin = `http://${frontendAuthority}`
const backendOrigin = `http://${localHost}:8000`
const apiPrefix = '/v1/'
const readPath = /^\/v1\/(?:clips(?:\/[a-z0-9_-]+)?|artifacts\/[a-f0-9]{64})(?=\?|$)/i
const minimumTokenLength = 32

export const localServer = {
  host: localHost,
  port: frontendPort,
  strictPort: true,
  cors: false,
} satisfies ServerOptions

export function clipfarmProxy(token: string | undefined): Plugin {
  return {
    name: 'clipfarm-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = request.url ?? ''
        if (!path.startsWith(apiPrefix)) return next()

        const { host, origin, 'sec-fetch-site': fetchSite } = request.headers
        if (host !== frontendAuthority || (origin && origin !== frontendOrigin) ||
            (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) {
          response.writeHead(403).end()
          return
        }

        if (request.method !== 'GET' || !readPath.test(path)) {
          response.writeHead(404).end()
          return
        }

        if (!token || token.length < minimumTokenLength || !/^[!-~]+$/.test(token)) {
          response.writeHead(401).end()
          return
        }

        delete request.headers.cookie
        request.headers.authorization = `Bearer ${token}`
        next()
      })
    },
    config: () => ({ server: { proxy: { [apiPrefix]: backendOrigin } } }),
  }
}
