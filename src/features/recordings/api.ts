import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { liveRefreshMs } from '../../shared/change-stream'
import { ApiError, postJson, readJson } from '../../shared/api'
import { clipLayoutPreference, type ClipLayoutPreference } from '../../shared/clip-layout'
import { editorialVerdict } from '../../shared/editorial'
import { statusRefreshMs } from '../../shared/presentation'
import { recordingFields } from '../../shared/recording-fields'
import { sourceQuality } from '../../shared/source-quality'

const scansPath = '/v1/scans'
const pageSize = 25
const recentCount = 5
const jobRecordingRefreshMs = 60_000
const notFoundStatus = 404
const isUnavailableRecordingLibrary = (error: unknown) =>
  error instanceof ApiError && error.status === notFoundStatus
let libraryFallbackNoted = false
export const maximumNameLength = 120
const identifier = z.string().min(1)
const time = z.number().int().nonnegative()
const maybeText = z.string().nullish()
const share = z.number().min(0).max(1)
const signalIdentity = z.object({ name: identifier, family: identifier, producer: maybeText })
const scanSignal = signalIdentity.extend({
  state: z.enum(['available', 'unavailable']), reason: maybeText,
  reaction_delay_ms: time.nullish(), observed_until_ms: time.nullish(),
})
const contribution = signalIdentity.extend({
  percentile: share, rank: z.number().int().positive(), contribution: z.number(),
  nominated: z.boolean(), peak_ms: time,
})
const scan = z.object({
  id: identifier, url: z.string(), model: z.string(), name: maybeText, state: z.string(), reason: maybeText,
  creator: maybeText, profile_id: identifier.nullish(), duration_ms: time.nullish(), scanned_through_ms: time,
  scan_end_ms: time.nullable(), created_at: z.string(),
})
const scanSummary = scan.extend({ candidate_count: z.number() })
const candidate = z.object({
  id: z.number().int().positive(), start_ms: time, end_ms: time, anchor_ms: time, strength: z.number(), state: z.string(),
  score: z.number().nullish(), signals: z.array(contribution).nullish(),
  evidence: z.object({
    summary: maybeText, kind: maybeText,
    nominated_by: z.array(identifier).nullish(), agreeing_families: z.array(identifier).nullish(),
    chat_words: z.array(z.string()).nullish(),
    peak_rise_db: z.number().nullish(),
  }), preview_url: maybeText, reason: maybeText,
  run_id: identifier.nullable(),
  run: z.object({
    state: z.string(), disposition: maybeText, current_revision_id: z.number().nullable(),
    clip_deleted_at: maybeText, deleted_at: maybeText,
    editorial: editorialVerdict.nullish(),
  }).nullable(),
})
const webcamBox = z.object({ x: share, y: share, width: share, height: share })
const signalLanes = z.object({
  step_ms: z.number().int().positive(),
  lanes: z.array(z.object({ name: identifier, family: identifier, unit: z.string(), values: z.array(z.number().nullable()) })),
})
const scanDetail = scan.extend({
  coverage: z.array(z.tuple([time, time])),
  gaps: z.array(z.object({ start_ms: time, end_ms: time, reason: z.string() })),
  candidates: z.array(candidate),
  signals: z.array(scanSignal).nullish(),
  signal_lanes: signalLanes.nullish(),
  chat_replay_through_ms: time.nullish(),
  webcam_box: webcamBox.nullish(),
  webcam_box_origin: z.enum(['detected', 'owner']).nullish(),
  webcam_preview_artifact_id: maybeText,
  clip_layout: clipLayoutPreference.nullish(),
})
const jobRecording = scan.pick({ id: true, name: true, creator: true, url: true }).extend({
  candidates: z.array(candidate.pick({ id: true, preview_url: true, run_id: true, strength: true })),
})
const pickResult = z.object({
  candidate_id: z.number(), status: z.string(), reason: maybeText, run_id: identifier.optional(),
})
const scanUrl = (id: string) => `${scansPath}/${encodeURIComponent(id)}`

export const scanFields = recordingFields.extend({
  quality: sourceQuality.optional(),
  name: z.string().trim().max(maximumNameLength, `Keep the name to ${maximumNameLength} characters.`).optional(),
})

export type Candidate = z.infer<typeof candidate>
export type WebcamBox = z.infer<typeof webcamBox>
export type ScanDetail = z.infer<typeof scanDetail>
export type JobRecording = z.infer<typeof jobRecording>
export type PickResult = z.infer<typeof pickResult>
export type SignalLanes = z.infer<typeof signalLanes>
export type ScanSummary = z.infer<typeof scanSummary>
export const maximumPicks = 50
export const activeScanStates = new Set(['queued', 'scanning'])
const observingRunStates = new Set(['queued', 'running', 'waiting_quota', 'auth_required', 'blocked'])

type ScanCursor = { at: string; id: string }

function listScans(limit: number, before: ScanCursor | null, signal: AbortSignal, profileId?: string | null) {
  const params = new URLSearchParams({ limit: String(limit) })
  if (before) {
    params.set('before', before.at)
    params.set('before_id', before.id)
  }
  if (profileId) params.set('profile_id', profileId)
  return readJson(`${scansPath}?${params}`, z.array(scanSummary), signal)
}

export const recentScansQuery = queryOptions({
  queryKey: ['scans', 'recent'],
  queryFn: ({ signal }) => listScans(recentCount, null, signal),
  refetchInterval: liveRefreshMs,
})

export function scanListQuery(profileId?: string | null) {
  return infiniteQueryOptions({
    queryKey: ['scans', 'pages', profileId ?? ''],
    initialPageParam: null as ScanCursor | null,
    queryFn: ({ pageParam, signal }) => listScans(pageSize, pageParam, signal, profileId),
    getNextPageParam: (page) => {
      const last = page.at(-1)
      return last && page.length === pageSize ? { at: last.created_at, id: last.id } : undefined
    },
    refetchInterval: liveRefreshMs,
  })
}

export const scanPages = scanListQuery()

type LibraryCursor = { at: string; id: string }
type LibraryPage = { scans: ScanSummary[]; unavailable: boolean }

export function recordingLibraryQuery(filters?: URLSearchParams) {
  const criteria = filters?.toString() ?? ''
  return infiniteQueryOptions({
    queryKey: ['scans', 'library', criteria],
    initialPageParam: null as LibraryCursor | null,
    queryFn: async ({ pageParam, signal }): Promise<LibraryPage> => {
      const params = new URLSearchParams(criteria)
      params.set('limit', String(pageSize))
      if (pageParam) {
        params.set('cursor_at', pageParam.at)
        params.set('cursor_id', pageParam.id)
      }
      try {
        const scans = await readJson(`${scansPath}/library?${params}`, z.array(scanSummary), signal)
        return { scans, unavailable: false }
      } catch (error) {
        if (!isUnavailableRecordingLibrary(error)) throw error
        if (!libraryFallbackNoted) {
          libraryFallbackNoted = true
          console.warn('[Night Studio] ui.library.fallback The recordings library route is missing, so the plain list is used.')
        }
        if (criteria) return { scans: [], unavailable: true }
        // Keep the unfiltered library usable while a running backend awaits its restart.
        const scans = await listScans(pageSize, pageParam ?? null, signal)
        return { scans, unavailable: false }
      }
    },
    getNextPageParam: (page) => {
      const last = page.scans.at(-1)
      if (last && page.scans.length === pageSize) return { at: last.created_at, id: last.id }
    },
    refetchInterval: liveRefreshMs,
  })
}

export const recordingLibraryPages = recordingLibraryQuery()

export function scanQuery(id: string) {
  return queryOptions({
    queryKey: ['scans', 'detail', id],
    queryFn: ({ signal }) => readJson(scanUrl(id), scanDetail, signal),
    refetchInterval: ({ state }) => !state.data || activeScanStates.has(state.data.state) ||
      state.data.candidates.some((item) => item.state === 'requested' || (item.run && observingRunStates.has(item.run.state)))
      ? statusRefreshMs : false,
  })
}

export function jobRecordingQuery(id: string) {
  return queryOptions({
    queryKey: ['job-recordings', id],
    queryFn: ({ signal }) => readJson(scanUrl(id), jobRecording, signal),
    staleTime: jobRecordingRefreshMs,
    refetchInterval: jobRecordingRefreshMs,
    meta: { silentErrors: true },
  })
}

export function startScan(payload: z.infer<typeof scanFields>, key: string) {
  return postJson(scansPath, z.object({ id: identifier }), payload, key)
}

export function renameScan(id: string, name: string | null) {
  return postJson(`${scanUrl(id)}/name`, z.object({ id: identifier, name: maybeText }), { name })
}

export function rescanScan(id: string, model?: string) {
  return postJson(`${scanUrl(id)}/rescan`, z.object({ id: identifier }), { mode: 'auto', model })
}

export function cancelScan(id: string) {
  return postJson(`${scanUrl(id)}/cancel`, z.object({ id: identifier }))
}

export function pickCandidates(id: string, ids: number[]) {
  return postJson(`${scanUrl(id)}/picks`, z.object({ results: z.array(pickResult) }), { candidate_ids: ids })
}

export function setWebcamBox(id: string, box: WebcamBox | null) {
  return postJson(`${scanUrl(id)}/webcam`, z.object({ id: identifier }), { box })
}

export function setRecordingLayout(id: string, layout: ClipLayoutPreference | null) {
  return postJson(`${scanUrl(id)}/layout`, z.object({ id: identifier, clip_layout: clipLayoutPreference.nullable() }), { layout })
}
