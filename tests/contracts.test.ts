import { describe, expect, it } from 'vitest'
import { importFields, recordingFields, secondsToMilliseconds } from '../src/features/runs/api'
import { watchConfig } from '../src/features/sources/api'

const url = 'https://www.youtube.com/watch?v=iatsOnNoLiI'
const model = 'fixture-model'

describe('recording input', () => {
  it.each(['bad URL', 'http://youtu.be/iatsOnNoLiI', 'https://youtu.be/short', 'https://m.twitch.tv/videos/1234',
    `${url}&v=abcdefghijk`])('rejects %s without throwing', (value) => {
    expect(recordingFields.safeParse({ url: value, model }).success).toBe(false)
  })

  it('checks time bounds and preserves blank offsets', () => {
    expect(secondsToMilliseconds('')).toBeUndefined()
    expect(secondsToMilliseconds('1.125')).toBe(1125)
    expect(importFields.safeParse({ url, model, start_ms: 0, end_ms: 120_000 }).success).toBe(true)
    expect(importFields.safeParse({ url, model, start_ms: 0, end_ms: 120_001 }).success).toBe(false)
    expect(importFields.safeParse({ url, model, start_ms: 604_800_001 }).success).toBe(false)
    expect(importFields.safeParse({ url, model: 'invalid model' }).success).toBe(false)
  })
})

it('validates the complete watch configuration', () => {
  const base = {
    provider: 'youtube', channel_id: '@sample', creator: 'Sample', model,
    enabled: true, candidate_enabled: false, allowed_categories: [],
    online_poll_seconds: 60, offline_confirmations: 2, transition_grace_seconds: 120, stale_after_seconds: 180,
  }
  expect(watchConfig.safeParse(base).success).toBe(true)
  expect(watchConfig.safeParse({ ...base, online_poll_seconds: 2 }).success).toBe(false)
  expect(watchConfig.safeParse({ ...base, provider: 'twitch' }).success).toBe(false)
})
