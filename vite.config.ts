import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import { backendOrigin, gateway, localHost } from './server/gateway.ts'

const defaultPort = 5173

// A second copy (another branch or agent) runs beside the owner's by setting CLIPFARM_DEV_PORT (or passing
// --port) and CLIPFARM_API_ORIGIN (or CLIPFARM_API_UPSTREAM) in its .env; both default to the owner's usual ports.
export default defineConfig(({ command, mode, isPreview }) => {
  const localEnv = loadEnv(mode, process.cwd(), 'CLIPFARM_')
  const port = Number(localEnv.CLIPFARM_DEV_PORT || defaultPort)
  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
      command === 'serve' && !isPreview && {
        name: 'clipfarm-gateway',
        configureServer(server) {
          server.middlewares.use(gateway({
            port: server.config.server.port ?? port,
            upstream: localEnv.CLIPFARM_API_ORIGIN || localEnv.CLIPFARM_API_UPSTREAM || backendOrigin,
            token: localEnv.CLIPFARM_API_TOKEN,
            allowCommands: localEnv.CLIPFARM_DEV_COMMANDS === '1',
          }))
        },
      },
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { host: localHost, port, strictPort: true, cors: false },
  }
})
