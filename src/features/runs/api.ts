import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { liveRefreshMs } from '../../shared/change-stream'
import { postJson, readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'
import { recordingFields } from '../../shared/recording-fields'
import { editorialVerdict } from '../../shared/editorial'

export { recordingFields }

const jobsPath = '/v1/jobs'
const accountPath = '/v1/agent/status'
const resumePath = '/v1/operations/resume-account'
const pageSize = 30
const id = z.string().min(1)
const maybeText = z.string().nullish()
const artifactId = z.string().regex(/^[a-f0-9]{64}$/)
const jobGroups = z.enum(['active', 'waiting', 'failed', 'passed', 'done'])
const passAction = z.enum(['make_clip', 'ask_again'])
const run = z.object({
  id,
  state: z.string(),
  disposition: maybeText,
  current_revision_id: z.number().nullable(),
  approved_revision_id: z.number().nullish(),
  editorial: editorialVerdict.nullish(),
  profile_id: id.nullish(),
  created_at: z.string(),
  source_metadata: z.object({
    credit: z.object({ creator: maybeText, original_url: maybeText }).nullish(),
    video_link: z.object({ start_ms: z.number().nullish(), end_ms: z.number().nullish(), url: maybeText }).nullish(),
    origin: z.object({ scan_id: id.optional(), candidate_id: z.number().int().positive().nullish() }).nullish(),
    capture_context: z.object({ start_ms: z.number(), end_ms: z.number() }).nullish(),
    media_artifact_id: artifactId.nullish(),
    profile_id: id.nullish(),
  }),
})
const runDetail = run.extend({
  jobs: z.array(z.object({ id: z.number(), stage: z.string(), status: z.string(), attempts: z.number(), revision: z.number() })),
  invocations: z.array(z.object({ id: z.number(), state: z.string() })),
  passed_moment: z.object({ source_artifact_id: artifactId.nullish(), pass_job_id: z.number().int().positive().nullish() }).nullish(),
  pass_recovery: z.object({ action: passAction, note: maybeText }).nullish(),
})
const accountState = z.object({
  state: z.string(), reason: maybeText, reset_at: maybeText, active_invocations: z.number(),
  // Requests whose outcome is unknown; counted inside active_invocations. Older backends omit it.
  unresolved_invocations: z.number().optional(),
  // Clip jobs still bound to this editor. Older backends omit it.
  waiting_runs: z.number().optional(),
})
const providerAccount = accountState.extend({ provider: id })
const account = accountState.extend({
  default_provider: id.optional(),
  editorial_enabled: z.boolean(),
  providers: z.array(providerAccount).optional(),
})
const jobUrl = (runId: string) => `${jobsPath}/${encodeURIComponent(runId)}`

export type Run = z.infer<typeof run>
export type JobGroup = z.infer<typeof jobGroups>
export type PassAction = z.infer<typeof passAction>
export type ProviderAccountState = z.infer<typeof accountState> & { provider?: string }
export const busyStates = new Set(['queued', 'running'])
export const retryStates = new Set(['failed', 'blocked', 'waiting_quota', 'auth_required'])
export const resumableStates = new Set(['waiting_quota', 'auth_required', 'blocked'])

export function loadedRuns(pages: Run[][] | undefined) {
  return [...new Map(pages?.flat().map(run => [run.id, run])).values()]
}

export function runListQuery(profileId?: string | null, group?: JobGroup) {
  return infiniteQueryOptions({
    queryKey: ['runs', 'pages', profileId ?? '', group ?? ''],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(pageSize) })
      if (pageParam) params.set('before', pageParam)
      if (profileId) params.set('profile_id', profileId)
      if (group) params.set('group', group)
      return readJson(`${jobsPath}?${params}`, z.array(run), signal)
    },
    getNextPageParam: (page) => page.length === pageSize ? page.at(-1)?.created_at : undefined,
    refetchInterval: liveRefreshMs,
  })
}

export const runPages = runListQuery()

export function jobCountsQuery(profileId?: string | null) {
  const query = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : ''
  return queryOptions({
    queryKey: ['runs', 'counts', profileId ?? ''],
    queryFn: ({ signal }) => readJson(`${jobsPath}/counts${query}`, z.partialRecord(jobGroups, z.number().int().nonnegative()), signal),
    refetchInterval: liveRefreshMs,
  })
}

export function runQuery(runId: string) {
  return queryOptions({
    queryKey: ['runs', 'detail', runId],
    queryFn: ({ signal }) => readJson(jobUrl(runId), runDetail, signal),
    refetchInterval: (query) => query.state.data && !busyStates.has(query.state.data.state) &&
      !resumableStates.has(query.state.data.state)
      ? false : statusRefreshMs,
  })
}

const quotaResetMarginMs = 1_000

// A reset time produces no change event, so the account view refreshes when the earliest reset passes.
export function accountRefreshMs(data: z.infer<typeof account> | undefined, now = Date.now()) {
  const resets = [data?.reset_at, ...(data?.providers ?? []).map((provider) => provider.reset_at)]
    .map((value) => (value ? Date.parse(value) - now : Number.NaN))
    .filter((untilReset) => Number.isFinite(untilReset) && untilReset > 0)
  const poll = liveRefreshMs()
  return resets.length ? Math.min(poll, Math.min(...resets) + quotaResetMarginMs) : poll
}

export const accountQuery = queryOptions({
  queryKey: ['account'],
  queryFn: ({ signal }) => readJson(accountPath, account, signal),
  refetchInterval: (query) => accountRefreshMs(query.state.data),
})

export function accountStates(data: z.infer<typeof account>): ProviderAccountState[] {
  return data.providers?.length ? data.providers : [{ ...data, provider: data.default_provider }]
}

export function changeRun(runId: string, action: 'retry' | 'cancel') {
  return postJson(`${jobUrl(runId)}/${action}`, z.object({ id }))
}

export function recoverPass(runId: string, passJobId: number, action: PassAction, note?: string) {
  return postJson(`${jobUrl(runId)}/recover-pass`, z.object({ id }), { pass_job_id: passJobId, action, note })
}

// With `retryUnresolved` the owner accepts that a request with an unknown outcome may run again.
export function resumeAccount(provider?: string, retryUnresolved = false) {
  const params = new URLSearchParams()
  if (provider) params.set('provider', provider)
  if (retryUnresolved) params.set('retry_unresolved', 'true')
  const query = params.toString()
  return postJson(query ? `${resumePath}?${query}` : resumePath, z.unknown())
}

// Waiting clip jobs on `provider` move to the editor chosen in Settings.
export function moveWaitingRuns(provider: string) {
  return postJson(`/v1/operations/move-waiting-runs?provider=${encodeURIComponent(provider)}`,
    z.object({ moved: z.number(), provider: z.string() }))
}

const importsPath = '/v1/imports'
const maxWindowMs = 120_000
const maxRecordingOffsetMs = 604_800_000
const millisecondsPerSecond = 1_000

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
