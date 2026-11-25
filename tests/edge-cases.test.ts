import { describe, expect, it, vi } from 'vitest'
import { contentSecurityPolicy } from '../server/night-studio-server'
import { ApiError, busyRetryDelay, retryAfter, retryWhenBusy } from '../src/shared/api'
import { liveRefreshMs, streamResponseKind } from '../src/shared/change-stream'
import { reloadForStaleBuild, shouldPreloadPages } from '../src/shared/stale-build'
import { accountRefreshMs } from '../src/features/runs/api'
import { orderByMoment } from '../src/features/clips/moment-order'

describe('release server', () => {
  it('lets the layout editor show its blob preview', () => {
    const images = contentSecurityPolicy.split(';').find((directive) => directive.trim().startsWith('img-src'))
    expect(images?.split(' ')).toContain('blob:')
    expect(images?.split(' ')).toContain('https://static-cdn.jtvnw.net')
  })
})

describe('stale build after a deploy', () => {
  it('reloads once, then lets a repeated failure surface', () => {
    const values = new Map<string, string>()
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) }
    const reload = vi.fn()
    expect(reloadForStaleBuild(storage, reload, 100_000)).toBe(true)
    expect(reloadForStaleBuild(storage, reload, 105_000)).toBe(false)
    expect(reloadForStaleBuild(storage, reload, 120_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('still reloads when storage is unavailable', () => {
    const reload = vi.fn()
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => undefined }
    expect(reloadForStaleBuild(broken, reload)).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  })
})

describe('busy answers', () => {
  it('retries a 429 a few times after Retry-After, and nothing else', () => {
    const busy = new ApiError(429, undefined, 'POST /v1/layouts/preview', retryAfter(new Response(null, { status: 429, headers: { 'Retry-After': '2' } })))
    expect(retryWhenBusy(0, busy)).toBe(true)
    expect(retryWhenBusy(3, busy)).toBe(false)
    expect(retryWhenBusy(0, new ApiError(500))).toBe(false)
    expect(busyRetryDelay(0, busy)).toBe(2_000)
  })

  it('treats a busy change stream as polling, not an outage', () => {
    expect(streamResponseKind(429, false)).toBe('busy')
    expect(streamResponseKind(200, true)).toBe('open')
    expect(streamResponseKind(502, false)).toBe('down')
  })
})

describe('quota reset', () => {
  it('refreshes the account view just after the earliest reset', () => {
    const now = Date.parse('2026-11-25T10:00:00Z')
    const account = {
      state: 'waiting_quota', reason: null, reset_at: null, active_invocations: 0, editorial_enabled: true,
      providers: [{ provider: 'claude', state: 'waiting_quota', reason: null, reset_at: '2026-11-25T10:00:02Z', active_invocations: 0 }],
    }
    // Two seconds to the reset plus a one-second margin beats even the quick 5-second poll.
    expect(accountRefreshMs(account, now)).toBe(3_000)
    expect(accountRefreshMs({ ...account, providers: [] }, now)).toBe(liveRefreshMs())
  })
})

describe('clips from a recording', () => {
  it('follow the recording order with unknown moments last', () => {
    const clips = [{ id: 'late', at: 90 }, { id: 'unknown', at: undefined }, { id: 'early', at: 10 }]
    expect(orderByMoment(clips, (clip) => clip.at).map((clip) => clip.id)).toEqual(['early', 'late', 'unknown'])
  })
})

describe('idle preloading', () => {
  it('is skipped when the browser asks to save data', () => {
    expect(shouldPreloadPages({ saveData: true })).toBe(false)
    expect(shouldPreloadPages({ saveData: false })).toBe(true)
    expect(shouldPreloadPages(undefined)).toBe(true)
  })
})
