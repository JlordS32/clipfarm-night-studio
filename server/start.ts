import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { localHost } from './gateway.ts'
import { newSignInCode } from './owner-session.ts'
import { nightStudioServer } from './night-studio-server.ts'

const port = 4173
const envFile = fileURLToPath(new URL('../.env.local', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)
const token = process.env.CLIPFARM_API_TOKEN
const code = newSignInCode()
const server = nightStudioServer({ port, token, code })
server.listen(port, localHost, () => {
  console.log(`Night Studio is running at http://${localHost}:${port}/`)
  console.log(`One-time sign-in code: ${code}`)
})
