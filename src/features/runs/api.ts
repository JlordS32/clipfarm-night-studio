import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'

const jobsPath = '/v1/jobs'
const eventsPath = '/v1/events'
const accountPath = '/v1/agent/status'
const resumePath = '/v1/operations/resume-account'
const pageSize = 30
const id = z.string().min(1)
const maybeText = z.string().nullish()
const run = z.object({
  id,
  state: z.string(),
  disposition: maybeText,
  current_revision_id: z.number().nullable(),
  created_at: z.string(),
  source_metadata: z.object({
    credit: z.object({ creator: maybeText, original_url: maybeText }).nullish(),
    video_link: z.object({ start_ms: z.number().nullish(), end_ms: z.number().nullish(), url: maybeText }).nullish(),
    origin: z.object({ scan_id: id.optional() }).nullish(),
    capture_context: z.object({ start_ms: z.number(), end_ms: z.number() }).nullish(),
  }),
})
const runDetail = run.extend({
  jobs: z.array(z.object({ id: z.number(), stage: z.string(), status: z.string(), attempts: z.number(), revision: z.number() })),
  invocations: z.array(z.object({ id: z.number(), state: z.string() })),
})
const account = z.object({
  state: z.string(), reason: maybeText, reset_at: maybeText, active_invocations: z.number(), editorial_enabled: z.boolean(),
})
const event = z.object({ id: z.number(), run_id: id.nullable(), kind: z.string(), created_at: z.string() })
const jobUrl = (runId: string) => `${jobsPath}/${encodeURIComponent(runId)}`

export type Run = z.infer<typeof run>
export const busyStates = new Set(['queued', 'running'])
export const retryStates = new Set(['failed', 'blocked', 'waiting_quota', 'auth_required'])
export const resumableStates = new Set(['waiting_quota', 'auth_required', 'blocked'])

export const runPages = infiniteQueryOptions({
  queryKey: ['runs', 'pages'],
  initialPageParam: null as string | null,
  queryFn: ({ pageParam, signal }) => {
    const params = new URLSearchParams({ limit: String(pageSize) })
    if (pageParam) params.set('before', pageParam)
    return readJson(`${jobsPath}?${params}`, z.array(run), signal)
  },
  getNextPageParam: (page) => page.length === pageSize ? page.at(-1)?.created_at : undefined,
  refetchInterval: statusRefreshMs,
})

export function runQuery(runId: string) {
  return queryOptions({
    queryKey: ['runs', 'detail', runId],
    queryFn: ({ signal }) => readJson(jobUrl(runId), runDetail, signal),
    refetchInterval: (query) => query.state.data && !busyStates.has(query.state.data.state) &&
      !resumableStates.has(query.state.data.state)
      ? false : statusRefreshMs,
  })
}

export const accountQuery = queryOptions({
  queryKey: ['account'],
  queryFn: ({ signal }) => readJson(accountPath, account, signal),
  refetchInterval: statusRefreshMs,
})

export const activityQuery = infiniteQueryOptions({
  queryKey: ['activity'],
  initialPageParam: null as number | null,
  queryFn: ({ signal, pageParam }) => {
    const params = new URLSearchParams({ limit: String(pageSize) })
    if (pageParam !== null) params.set('before', String(pageParam))
    return readJson(`${eventsPath}?${params}`, z.array(event), signal)
  },
  getNextPageParam: (page) => page.length === pageSize ? page.at(-1)?.id : undefined,
  refetchInterval: statusRefreshMs,
})

export function changeRun(runId: string, action: 'retry' | 'cancel') {
  return postJson(`${jobUrl(runId)}/${action}`, z.object({ id }))
}

export function resumeAccount() {
  return postJson(resumePath, z.unknown())
}

const importsPath = '/v1/imports'
const maxWindowMs = 120_000
const maxRecordingOffsetMs = 604_800_000
const millisecondsPerSecond = 1_000
const youtubeId = /^[A-Za-z0-9_-]{11}$/
const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const twitchHosts = new Set(['twitch.tv', 'www.twitch.tv'])

export const recordingFields = z.object({
  url: z.string().trim().max(2000).refine((value) => {
    const url = URL.parse(value)
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return false
    const host = url.hostname
    if (youtubeHosts.has(host) && url.pathname === '/watch') {
      const ids = url.searchParams.getAll('v')
      return ids.length === 1 && youtubeId.test(ids[0])
    }
    return (youtubeHosts.has(host) && /^\/(?:shorts|live)\/[A-Za-z0-9_-]{11}$/.test(url.pathname)) ||
      (host === 'youtu.be' && youtubeId.test(url.pathname.slice(1))) ||
      (twitchHosts.has(host) && /^\/videos\/[0-9]{1,30}$/.test(url.pathname))
  }, 'Use a public YouTube recording or Twitch VOD URL.'),
  model: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/, 'Enter a configured model identifier.'),
})

export const importFields = recordingFields.extend({
  start_ms: z.number().int().nonnegative().max(maxRecordingOffsetMs).optional(),
  end_ms: z.number().int().nonnegative().max(maxRecordingOffsetMs).optional(),
}).refine(({ start_ms = 0, end_ms }) => end_ms === undefined ||
  (end_ms > start_ms && end_ms - start_ms <= maxWindowMs), 'Choose a range up to 120 seconds with the end after the start.')

export function secondsToMilliseconds(seconds: FormDataEntryValue | null) {
  if (typeof seconds !== 'string' || !seconds.trim()) return undefined
  return Math.round(Number(seconds) * millisecondsPerSecond)
}

export function importRecording(payload: z.infer<typeof importFields>, key: string) {
  return postJson(importsPath, z.object({ id }), payload, key)
}
