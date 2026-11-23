import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'
import { gateway, localHost } from './server/gateway.ts'

const port = 5173

export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    command === 'serve' && !isPreview && {
      name: 'clipfarm-gateway',
      configureServer(server) {
        const localEnv = loadEnv(mode, process.cwd(), 'CLIPFARM_')
        server.middlewares.use(gateway({
          port: server.config.server.port ?? port,
          token: localEnv.CLIPFARM_API_TOKEN,
          upstream: localEnv.CLIPFARM_API_UPSTREAM,
          allowCommands: localEnv.CLIPFARM_DEV_COMMANDS === '1',
        }))
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: localHost, port, strictPort: true, cors: false },
}))
