import { afterEach, describe, expect, it, vi } from 'vitest'
import { friendlyReason } from '../src/shared/error-messages'
import { signInDaysLeft, signInEndingSoon, signInNote } from '../src/features/publishing/presentation'
import type { Candidate, ScanDetail } from '../src/features/recordings/api'
import { embedUrl, isRanking, orderMoments, production, scanStatusLabel, signalsAgree, youtubeVideoId } from '../src/features/recordings/presentation'
import { momentReason, reading, relativeScore, topShare } from '../src/features/recordings/signal-readings'
import { clipStatus, loadedClips, reviewGroup, sourceAtClip } from '../src/features/clips/presentation'
import type { Clip } from '../src/features/clips/api'
import type { Run } from '../src/features/runs/api'
import { affectedKeys, parseFrame } from '../src/shared/change-stream'
import { externalUrl, offset, sentence } from '../src/shared/presentation'
import { platformOf, recordingThumbnail, youtubeThumbnail } from '../src/shared/platform'
import { clipLayoutPreference, customLayoutValue } from '../src/shared/clip-layout'
import { workBadges } from '../src/features/workspace/use-work-badges'
import { verdictHeading } from '../src/shared/editorial'

const moment = (fields: Partial<Candidate>): Candidate => ({
  id: 1, start_ms: 0, end_ms: 30_000, anchor_ms: 10_000, strength: 12, state: 'available',
  evidence: { summary: 'Audio change' }, preview_url: null, reason: null, run_id: null, run: null, ...fields,
} as Candidate)
const run = (fields: Partial<NonNullable<Candidate['run']>>) => ({ state: 'succeeded', disposition: null, current_revision_id: null, ...fields }) as Candidate['run']

describe('moment production status', () => {
  it('names every stage of a picked moment', () => {
    const cases: [Candidate, string][] = [
      [moment({}), ''],
      [moment({ state: 'requested' }), 'Waiting for queue capacity'],
      [moment({ state: 'queued' }), 'Queued for production'],
      [moment({ state: 'queued', run: run({ state: 'running' }) }), 'In production'],
      [moment({ state: 'queued', run: run({ state: 'waiting_quota' }) }), 'Paused: waiting quota'],
      [moment({ state: 'queued', run: run({ current_revision_id: 4 }) }), 'Clip ready'],
      [moment({ state: 'queued', run: run({ disposition: 'reject' }) }), 'Editor skipped this moment'],
      [moment({ state: 'queued', run: run({ disposition: 'needs_review' }) }), 'Editor unsure, no clip made'],
      [moment({ state: 'queued', run: run({ state: 'failed' }) }), 'Production failed'],
      [moment({ state: 'queued', run: run({ current_revision_id: 4, clip_deleted_at: '2026-11-25' }) }), 'Clip deleted'],
      [moment({ state: 'queued', run: run({ state: 'failed', deleted_at: '2026-11-25' }) }), 'Clip job deleted'],
    ]
    for (const [item, text] of cases) expect(production(item)?.text ?? '', text).toBe(text)
    expect(production(moment({ state: 'queued', run: run({ current_revision_id: 4 }) }))?.clipReady).toBe(true)
    expect(production(moment({ state: 'queued', run: run({ deleted_at: 'x' }) }))?.removed).toBe('job')
  })
})

describe('moment order and scan state', () => {
  const moments = [moment({ id: 1, start_ms: 300, score: 0.02 }), moment({ id: 2, start_ms: 100, score: 0.05 }),
    moment({ id: 3, start_ms: 200, score: 0.02 }), moment({ id: 4, start_ms: 50, score: null })]

  it('ranks by score with ties and unscored moments by time, or orders by time', () => {
    expect(orderMoments(moments, false).map((item) => item.id)).toEqual([2, 3, 1, 4])
    expect(orderMoments(moments, true).map((item) => item.id)).toEqual([4, 2, 3, 1])
  })

  it('says a scan is ranking once the audio pass reaches the end', () => {
    const scan = { state: 'scanning', scanned_through_ms: 600_000, scan_end_ms: 600_000 }
    expect(isRanking(scan)).toBe(true)
    expect(scanStatusLabel(scan)).toBe('Ranking moments')
    expect(scanStatusLabel({ ...scan, scanned_through_ms: 1 })).toBe('Scanning recording')
    expect(isRanking({ ...scan, scan_end_ms: null })).toBe(false)
  })

  it('counts signals as agreeing only across two families', () => {
    expect(signalsAgree(moment({ evidence: { summary: '', agreeing_families: ['audio', 'audience'] } }))).toBe(true)
    expect(signalsAgree(moment({ evidence: { summary: '', agreeing_families: ['audio', 'audio'] } }))).toBe(false)
  })
})

describe('embedded players', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('plays YouTube between the bounds and Twitch from the start', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=iatsOnNoLiI')).toBe('iatsOnNoLiI')
    expect(youtubeVideoId('https://evil.test/watch?v=iatsOnNoLiI')).toBeUndefined()
    const youtube = new URL(embedUrl('https://www.youtube.com/watch?v=iatsOnNoLiI', 61_500, 90_200) ?? '')
    expect(youtube.origin).toBe('https://www.youtube-nocookie.com')
    expect([youtube.searchParams.get('start'), youtube.searchParams.get('end')]).toEqual(['61', '91'])
    vi.stubGlobal('window', { location: { hostname: 'localhost' } })
    const twitch = new URL(embedUrl('https://www.twitch.tv/videos/123', 3_725_000, 3_760_000) ?? '')
    expect(twitch.searchParams.get('time')).toBe('1h2m5s')
    expect(twitch.searchParams.get('parent')).toBe('localhost')
    expect(embedUrl('https://example.com/video', 0, 1)).toBeUndefined()
  })
})

describe('signal readings', () => {
  const scan = { signals: [{ name: 'chat', state: 'unavailable', reason: 'no_chat_replay' }] } as unknown as ScanDetail

  it('reads a signal as unavailable, observed or quiet', () => {
    const observed = moment({ signals: [{ name: 'audio_rise', percentile: 0.97, nominated: true }] } as Partial<Candidate>)
    expect(reading(scan, observed, 'chat')).toEqual({ state: 'unavailable', reason: 'No chat replay for this recording' })
    expect(reading(scan, observed, 'audio_rise')).toEqual({ state: 'reading', percentile: 0.97, nominated: true })
    expect(reading(scan, moment({}), 'audio_rise')).toEqual({ state: 'quiet' })
  })

  it('scores against the best moment and names the share', () => {
    expect(relativeScore(0.03, 0.06)).toBe(50)
    expect(relativeScore(null, 0.06)).toBeUndefined()
    expect(relativeScore(0.03, 0)).toBeUndefined()
    expect([topShare(0.97), topShare(0.995), topShare(0.9999)]).toEqual(['Top 3%', 'Top 0.5%', 'Top 0.1%'])
  })

  it('explains why a moment was picked', () => {
    expect(momentReason(moment({ strength: 9.5 }))).toBe('Loud +9.5 dB')
    expect(momentReason(moment({ evidence: { summary: '', nominated_by: ['chat', 'audio_rise'], chat_words: ['lol', 'bro', 'what', 'no'], peak_rise_db: 14 } })))
      .toBe('Chat: “lol”, “bro”, “what” · Loud +14.0 dB')
    expect(momentReason(moment({ evidence: { summary: '', nominated_by: ['chat'] } }))).toBe('Chat spike')
  })
})

describe('clip review state', () => {
  const clip = (fields: Partial<Clip>) => ({ run_id: 'r', state: 'succeeded', disposition: null, current_revision_id: 2, approved_revision_id: null, ...fields }) as Clip

  it('labels and groups each review outcome', () => {
    expect(clipStatus(clip({ approved_revision_id: 2 })).text).toBe('Approved')
    expect(clipStatus(clip({ approved_revision_id: 1 })).text).toBe('Needs review')
    expect(clipStatus(clip({ disposition: 'reject' })).text).toBe('Rejected')
    expect(clipStatus(clip({ disposition: 'changes_requested' })).text).toBe('Changes requested')
    expect(clipStatus(clip({ state: 'waiting_quota' })).text).toBe('Waiting quota')
    expect(reviewGroup(clip({}))).toBe('ready')
    expect(reviewGroup(clip({ disposition: 'reject' }))).toBe('reviewed')
    expect(reviewGroup(clip({ state: 'running' }))).toBe('assessing')
  })

  it('keeps one copy of a clip that appears on two pages', () => {
    expect(loadedClips([[clip({ run_id: 'a' })], [clip({ run_id: 'a', current_revision_id: 3 }), clip({ run_id: 'b' })]]).map((item) => item.current_revision_id))
      .toEqual([3, 2])
  })
})

describe('navigation badges', () => {
  it('counts clips to review and unfinished jobs, as a lower bound when more pages exist', () => {
    const clips = [{ run_id: 'a', state: 'succeeded', disposition: null, current_revision_id: 1, approved_revision_id: null }] as Clip[]
    const runs = [{ state: 'running' }, { state: 'failed' }, { state: 'succeeded' }] as Run[]
    const badges = workBadges(clips, false, runs, true)
    expect(badges.get('/review')).toEqual({ text: '1', description: '1 clip to review' })
    expect(badges.get('/jobs')).toEqual({ text: '2+', description: 'At least 2 active or retryable clip jobs' })
    expect(workBadges([], false, [], false).get('/review')).toBeUndefined()
  })
})

describe('change stream frames', () => {
  it('reads multi-line data and maps every change to the views it refreshes', () => {
    expect(parseFrame('id: 9\nevent: change\ndata: {"a":\ndata: 1}')).toEqual({ id: '9', event: 'change', data: '{"a":\n1}' })
    expect(parseFrame(': heartbeat')).toEqual({})
    expect(affectedKeys('scan_updated')).toContain('streamers')
    expect(affectedKeys('settings_updated')).toEqual(['settings', 'activity'])
    expect(affectedKeys('account_resumed')).toContain('account')
    expect(affectedKeys('run_deleted')).toEqual(expect.arrayContaining(['runs', 'clips', 'scans', 'storage']))
  })
})

describe('shared formatting and links', () => {
  it('lets only plain https links out', () => {
    expect(externalUrl('https://www.youtube.com/watch?v=x')).toBe('https://www.youtube.com/watch?v=x')
    for (const unsafe of ['javascript:alert(1)', 'http://example.com', 'https://user:pass@example.com', 'not a url', null]) {
      expect(externalUrl(unsafe), String(unsafe)).toBeUndefined()
    }
  })

  it('formats offsets and backend codes', () => {
    expect(offset(3_725_999)).toBe('01:02:05')
    expect(sentence('coverage_gaps')).toBe('Coverage gaps')
    expect(sentence(null)).toBe('Unavailable')
  })

  it('names the platform by host, not by a look-alike', () => {
    expect(platformOf('https://m.youtube.com/watch?v=x')).toBe('youtube')
    expect(platformOf('https://youtu.be/x')).toBe('youtube')
    expect(platformOf('https://www.twitch.tv/videos/1')).toBe('twitch')
    expect(platformOf('https://notyoutube.com/watch')).toBeUndefined()
    expect(platformOf('https://evil-twitch.tv/videos/1')).toBeUndefined()
    expect(youtubeThumbnail('https://www.youtube.com/watch?v=iatsOnNoLiI')).toBe('https://i.ytimg.com/vi/iatsOnNoLiI/mqdefault.jpg')
    expect(youtubeThumbnail('https://www.youtube.com/watch?v=bad')).toBeUndefined()
    expect(recordingThumbnail({ id: 'scan-1', url: 'https://www.twitch.tv/videos/1302227402' }))
      .toBe('/v1/scans/scan-1/poster')
  })

  it('accepts built-in and saved custom layouts only', () => {
    const id = '11111111-1111-4111-8111-000000000001'
    expect(clipLayoutPreference.safeParse('stack').success).toBe(true)
    expect(clipLayoutPreference.safeParse(customLayoutValue(id)).success).toBe(true)
    expect(clipLayoutPreference.safeParse('custom:not-a-uuid').success).toBe(false)
    expect(clipLayoutPreference.safeParse('mosaic').success).toBe(false)
  })
})

describe('editor verdicts', () => {
  it('heads a clip rendered as picked by how it was made, not as an editor decision', () => {
    expect(verdictHeading({ stage: 'as_picked', outcome: 'keep', reason: 'Rendered as picked' })).toBe('Rendered as picked')
    expect(verdictHeading({ stage: 'select', outcome: 'keep', reason: 'Clear reaction' })).toBe('Why the editor kept it')
    expect(verdictHeading({ stage: 'select', outcome: 'reject', reason: 'No payoff' })).toBe('Why the editor skipped it')
  })
})

describe('scan coverage parts', () => {
  it('splits planned time into analyzed, the largest gap reasons, other gaps and not scanned yet', async () => {
    const { coverageParts } = await import('../src/features/analytics/coverage')
    const gaps = [
      { reason: 'media_unavailable', duration_ms: 5 }, { reason: 'scan_time_limit', duration_ms: 20 },
      { reason: 'coverage_gaps', duration_ms: 10 }, { reason: 'recording_length_limit', duration_ms: 3 },
    ]
    const parts = coverageParts(50, 100, gaps)
    expect(parts.map((part) => [part.label, part.ms])).toEqual([
      ['Analyzed', 50], ['Scan time limit', 20], ['Coverage gaps', 10], ['Media unavailable', 5], ['Other gaps', 3], ['Not scanned yet', 12],
    ])
    expect(parts.reduce((total, part) => total + part.ms, 0)).toBe(100)
    expect(coverageParts(100, 100, []).map((part) => part.key)).toEqual(['analyzed'])
  })
})

describe('streamer filters', () => {
  it('searches names, handles and notes, filters by platform and activity, and sorts', async () => {
    const { filterStreamers, readStreamerFilters } = await import('../src/features/streamers/streamer-filters')
    const base = { notes: null, channel_id: null, handle: null, avatar_url: null, created_at: '2026-01-01T00:00:00Z' }
    const streamers = [
      { ...base, id: 'a', name: 'Kai', provider: 'twitch' as const, handle: 'kaicenat', recording_count: 3, clip_count: 0, watch_count: 1, updated_at: '2026-03-01T00:00:00Z' },
      { ...base, id: 'b', name: 'abe', provider: 'youtube' as const, notes: 'Heist crew regular', recording_count: 5, clip_count: 4, watch_count: 0, updated_at: '2026-02-01T00:00:00Z' },
      { ...base, id: 'c', name: 'Zed', provider: null, recording_count: 0, clip_count: 0, watch_count: 0, updated_at: '2026-04-01T00:00:00Z' },
    ]
    const ids = (query: string) => filterStreamers(streamers, readStreamerFilters(new URLSearchParams(query))).map((streamer) => streamer.id)
    expect(ids('')).toEqual(['b', 'a', 'c'])
    expect(ids('q=KAICENAT')).toEqual(['a'])
    expect(ids('q=heist')).toEqual(['b'])
    expect(ids('platform=none')).toEqual(['c'])
    expect(ids('platform=twitch&activity=watched')).toEqual(['a'])
    expect(ids('activity=clips')).toEqual(['b'])
    expect(ids('activity=idle')).toEqual(['c'])
    expect(ids('sort=recordings')).toEqual(['b', 'a', 'c'])
    expect(ids('sort=updated')).toEqual(['c', 'a', 'b'])
    expect(readStreamerFilters(new URLSearchParams('platform=myspace&sort=bogus'))).toMatchObject({ platform: '', sort: 'name' })
  })
})

describe('channel sign-in reminders', () => {
  const channel = (hours: number | null, mode: 'clipfarm' | 'own' = 'own') => ({
    id: 1, provider: 'youtube' as const, channel_id: 'UC1', title: 'Night', avatar_url: null, client_mode: mode, state: 'connected' as const,
    paused_until: null, defaults: {}, connected_at: '2026-11-28T00:00:00Z',
    sign_in_expires_at: hours === null ? null : new Date(Date.UTC(2026, 10, 29) + hours * 3_600_000).toISOString(),
  })
  const now = Date.UTC(2026, 10, 29)
  it('counts the days left and warns only near the end', () => {
    expect(signInDaysLeft(channel(null), now)).toBeUndefined()
    expect(signInDaysLeft(channel(5 * 24), now)).toBe(5)
    expect(signInEndingSoon(channel(5 * 24), now)).toBe(false)
    expect(signInEndingSoon(channel(20), now)).toBe(true)
    expect(signInNote(channel(20), now)).toBe('Sign-in ends tomorrow. Set your Google project to In production to stop this.')
    expect(signInNote(channel(-1, 'clipfarm'), now)).toMatch(/^Sign-in ends today\. ClipFarm’s Google app is in testing/)
  })
})

describe('publishing reasons', () => {
  it('shows why a YouTube sign-in was refused instead of a generic error', () => {
    expect(friendlyReason('This Google account has no YouTube channel.')).toBe('This Google account has no YouTube channel.')
    expect(friendlyReason('Allow ClipFarm to upload videos on Google\'s page to connect a channel.')).toMatch(/^Allow ClipFarm/)
    expect(friendlyReason('YouTube refused to read your channel.')).toBe('YouTube refused to read your channel.')
    expect(friendlyReason('This Google account needs a YouTube channel first.')).toMatch(/needs a YouTube channel/)
    expect(friendlyReason('Some internal check failed.')).toBeUndefined()
  })
})

describe('sourceAtClip', () => {
  it('opens YouTube and Twitch sources at the clip start', () => {
    expect(sourceAtClip('https://www.youtube.com/watch?v=iatsOnNoLiI', 3_725_400)).toBe('https://www.youtube.com/watch?v=iatsOnNoLiI&t=3725s')
    expect(sourceAtClip('https://youtu.be/iatsOnNoLiI?t=10', 90_000)).toBe('https://youtu.be/iatsOnNoLiI?t=90s')
    expect(sourceAtClip('https://www.twitch.tv/videos/123', 3_725_400)).toBe('https://www.twitch.tv/videos/123?t=1h2m5s')
  })

  it('keeps the plain link for other sites or an unknown start', () => {
    expect(sourceAtClip('https://example.com/video', 5_000)).toBe('https://example.com/video')
    expect(sourceAtClip('https://youtu.be/iatsOnNoLiI', undefined)).toBe('https://youtu.be/iatsOnNoLiI')
  })
})
