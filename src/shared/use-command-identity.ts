import { useRef } from 'react'

type Identity = { fingerprint: string; key: string }
type Command = 'import' | 'scan' | 'edit'

function readIdentity(storageKey: string): Identity | undefined {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (value && typeof value === 'object' && 'fingerprint' in value && 'key' in value &&
        typeof value.fingerprint === 'string' && typeof value.key === 'string') {
      return { fingerprint: value.fingerprint, key: value.key }
    }
  } catch {
    // Session storage may be unavailable for this browser profile.
  }
}

function writeIdentity(storageKey: string, identity?: Identity) {
  try {
    if (identity) sessionStorage.setItem(storageKey, JSON.stringify(identity))
    else sessionStorage.removeItem(storageKey)
  } catch {
    // The form still retains its current in-memory identity.
  }
}

export function useCommandIdentity(command: Command) {
  const latest = useRef<Identity | undefined>(undefined)
  const storageKey = `clipfarm.pending.${command}`

  return {
    async keyFor(body: unknown) {
      const bytes = new TextEncoder().encode(JSON.stringify(body))
      const sha256 = await crypto.subtle.digest('SHA-256', bytes)
      const fingerprint = String(new Uint8Array(sha256))
      const existing = latest.current ?? readIdentity(storageKey)
      if (existing?.fingerprint === fingerprint) return existing.key
      const identity = { fingerprint, key: crypto.randomUUID() }
      latest.current = identity
      writeIdentity(storageKey, identity)
      return identity.key
    },
    confirmed() {
      latest.current = undefined
      writeIdentity(storageKey)
    },
  }
}
