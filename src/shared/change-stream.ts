import { useEffect, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { statusRefreshMs } from './presentation'

const streamPath = '/v1/events/stream'
const batchMs = 250
const retryMs = [1_000, 2_000, 5_000, 15_000]

type Frame = { id?: string; event?: string; data?: string }

const busyStreamRetryMs = 30_000

// 429 means every stream slot is taken (many open tabs): this tab polls instead, quietly, and tries again later.
export function streamResponseKind(status: number, hasBody: boolean): 'open' | 'busy' | 'down' {
  if (status === 429) return 'busy'
  return status >= 200 && status < 300 && hasBody ? 'open' : 'down'
}

class StreamBusy extends Error {}

// While the stream is connected it refreshes changed views itself, so polling is only a safety net.
const connectedRefreshMs = 60_000
let streamConnected = false

// A refetch interval for views the change stream keeps current: slow while it is connected, quick while it is down.
export function liveRefreshMs() {
  return streamConnected ? connectedRefreshMs : statusRefreshMs
}

function setConnected(cache: QueryClient, connected: boolean) {
  if (streamConnected === connected) return
  streamConnected = connected
  // Intervals are re-read after each fetch, so refetching on-screen views applies the new pace at once.
  if (!connected) void cache.refetchQueries({ type: 'active' })
}

// Which cached views a change touches. Scan frames carry scan progress and candidate picks; every other kind is a
// committed activity event (job stage, review, edit, settings, account or deletion).
export function affectedKeys(kind: string): string[] {
  if (kind === 'scan_updated' || kind === 'scan_candidate_updated') return ['scans', 'job-recordings', 'quality', 'analytics', 'streamers']
  if (kind === 'settings_updated') return ['settings', 'activity']
  if (kind === 'editorial_provider_checked') return ['editorial-providers', 'activity']
  if (kind === 'editorial_credential_mode_changed') return ['editorial-providers', 'editorial-usage', 'account', 'activity']
  if (kind.startsWith('account')) return ['account', 'runs', 'activity']
  if (kind.startsWith('publication') || kind.startsWith('channel_') || kind === 'publishing_quota_reached') return ['publishing', 'clips', 'activity']
  return ['activity', 'runs', 'clips', 'clip-edits', 'clip-card', 'scans', 'storage', 'quality', 'streamers', 'analytics']
}

export function parseFrame(text: string): Frame {
  const frame: Frame = {}
  for (const line of text.split('\n')) {
    const separator = line.indexOf(':')
    if (separator <= 0) continue
    const field = line.slice(0, separator)
    const value = line.slice(separator + 1).replace(/^ /, '')
    if (field === 'id' || field === 'event') frame[field] = value
    else if (field === 'data') frame.data = (frame.data ? frame.data + '\n' : '') + value
  }
  return frame
}

function kindOf(frame: Frame) {
  try {
    const payload: unknown = JSON.parse(frame.data ?? '{}')
    return typeof payload === 'object' && payload && 'kind' in payload && typeof payload.kind === 'string' ? payload.kind : ''
  } catch {
    return ''
  }
}

async function follow(cache: QueryClient, signal: AbortSignal, setDelayed: (delayed: boolean) => void) {
  let cursor: string | undefined
  let failures = 0
  let pending = new Set<string>()
  let timer: number | undefined
  const flush = () => {
    const keys = pending
    pending = new Set()
    timer = undefined
    for (const key of keys) void cache.invalidateQueries({ queryKey: [key] })
  }
  const schedule = (keys: string[]) => {
    for (const key of keys) pending.add(key)
    timer ??= window.setTimeout(flush, batchMs)
  }
  signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })

  while (!signal.aborted) {
    try {
      const response = await fetch(streamPath, { signal, cache: 'no-store', headers: cursor ? { 'Last-Event-ID': cursor } : {} })
      const kind = streamResponseKind(response.status, Boolean(response.body))
      if (kind === 'busy') throw new StreamBusy()
      if (kind === 'down' || !response.body) throw new Error(`Change stream returned ${response.status}`)
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      let ready = false
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buffer = (buffer + value).replaceAll('\r\n', '\n')
        let end: number
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const frame = parseFrame(buffer.slice(0, end))
          buffer = buffer.slice(end + 2)
          if (frame.event === 'ready') {
            ready = true
            setConnected(cache, true)
            const reconnecting = failures > 0
            failures = 0
            setDelayed(false)
            // A cursor ahead of the server means a different or reset database: drop it and refresh everything.
            if (reconnecting || (cursor !== undefined && frame.id !== undefined && Number(frame.id) < Number(cursor))) {
              void cache.invalidateQueries()
            }
          } else if (frame.event === 'change') {
            schedule(affectedKeys(kindOf(frame)))
          }
          if (frame.id !== undefined) cursor = frame.id
        }
      }
      if (!ready && !signal.aborted) throw new Error('Change stream closed before becoming ready')
    } catch (error) {
      if (signal.aborted) return
      setConnected(cache, false)
      if (error instanceof StreamBusy) {
        await new Promise(resolve => window.setTimeout(resolve, busyStreamRetryMs))
        continue
      }
      failures += 1
      if (failures === 1) {
        const message = error instanceof Error ? error.message : 'Change stream failed'
        console.warn(`[Night Studio] ui.change_stream.down ${message}`)
      }
      setDelayed(true)
    }
    await new Promise(resolve => window.setTimeout(resolve, retryMs[Math.min(failures, retryMs.length - 1)]))
  }
}

// Keeps cached views current from the backend's change stream; polling stays as the fallback when it is down.
export function useChangeStream() {
  const cache = useQueryClient()
  const [delayed, setDelayed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void follow(cache, controller.signal, setDelayed)
    return () => {
      controller.abort()
      streamConnected = false
    }
  }, [cache])
  return delayed
}
