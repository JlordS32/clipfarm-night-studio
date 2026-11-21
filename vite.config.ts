import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { clipfarmProxy, localServer } from './server/clipfarm-proxy.ts'

export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    command === 'serve' && !isPreview && clipfarmProxy(loadEnv(mode, process.cwd(), 'CLIPFARM_').CLIPFARM_API_TOKEN),
  ],
  server: localServer,
}))
