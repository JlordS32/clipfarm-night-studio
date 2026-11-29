import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'
import { liveRefreshMs } from '../../shared/change-stream'

const clipsPath = '/v1/clips'
export { artifactUrl } from '../../shared/artifact-url'
const pageSize = 24
const activeRefreshMs = 5_000
const revisionId = z.number().int().positive()
const artifactId = z.string().regex(/^[a-f0-9]{64}$/)
const editorialDecision = z.object({
  title: z.string().optional(),
  reason: z.string().optional(),
  disposition: z.string().optional(),
  layout: z.string().optional(),
  start_ms: z.number().int().nonnegative().optional(),
}).nullish()
const assessment = z.object({ reason: z.string().optional(), outcome: z.string().optional() }).nullish()
const clip = z.object({
  run_id: z.string().min(1),
  state: z.string(),
  disposition: z.string().nullable(),
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  profile_id: z.string().min(1).nullish(),
  artifact_id: artifactId.nullish(),
  technical: z.object({ duration_ms: z.number().positive().optional().catch(undefined) }).nullish().catch(undefined),
  created_at: z.iso.datetime({ offset: true }),
  decision: editorialDecision,
  assessment,
  published: z.boolean().optional(),
  // The platforms the clip is published on, and whether an upload is waiting or on its way. Older backends omit them.
  published_on: z.array(z.enum(['youtube', 'tiktok', 'facebook', 'instagram'])).catch([]).optional(),
  publishing: z.boolean().optional(),
})
const clipList = z.array(clip)
const review = z.object({
  id: revisionId,
  revision_id: revisionId,
  action: z.string(),
  created_at: z.string(),
})
const revision = z.object({
  id: revisionId,
  revision: z.number().int().nonnegative(),
  artifact_id: artifactId,
  decision: editorialDecision,
  technical: z.record(z.string(), z.unknown()).nullish(),
  assessment,
})
const clipDetail = z.object({
  state: z.string(),
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  revisions: z.array(revision),
  reviews: z.array(review),
  archived_at: z.string().nullish(),
})

export type Clip = z.infer<typeof clip>
export type ClipDetail = z.infer<typeof clipDetail>
export type ReviewAction = 'approve' | 'reject' | 'changes_requested'
export const clipCompleteState = 'succeeded'

export function clipListQuery(profileId?: string | null) {
  return infiniteQueryOptions({
    queryKey: ['clips', 'list', profileId ?? ''],
    initialPageParam: null as number | null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: String(pageSize) })
      if (pageParam !== null) params.set('before', String(pageParam))
      if (profileId) params.set('profile_id', profileId)
      return readJson(`${clipsPath}?${params}`, clipList, signal)
    },
    getNextPageParam: (lastPage) => lastPage.length === pageSize
      ? lastPage.at(-1)?.current_revision_id
      : undefined,
    refetchInterval: liveRefreshMs,
  })
}

type GalleryCursor = { createdAt: string; revisionId: number }

export function galleryClipQuery(profileId: string, filters: URLSearchParams) {
  const criteria = filters.toString()
  return infiniteQueryOptions({
    queryKey: ['clips', 'gallery', profileId, criteria],
    initialPageParam: null as GalleryCursor | null,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams(criteria)
      params.set('limit', String(pageSize))
      if (profileId) params.set('profile_id', profileId)
      if (pageParam) {
        params.set('cursor_at', pageParam.createdAt)
        params.set('cursor_id', String(pageParam.revisionId))
      }
      return readJson(`${clipsPath}/gallery?${params}`, clipList, signal)
    },
    getNextPageParam: (lastPage) => {
      const last = lastPage.at(-1)
      if (last && lastPage.length === pageSize) return { createdAt: last.created_at, revisionId: last.current_revision_id }
    },
  })
}

export const clipPages = clipListQuery()

export function clipQuery(runId: string) {
  return queryOptions({
    queryKey: ['clips', 'detail', runId],
    queryFn: ({ signal }) => readJson(`${clipsPath}/${encodeURIComponent(runId)}`, clipDetail, signal),
    refetchInterval: liveRefreshMs,
  })
}

export function clipCardRevision(clip: Clip) {
  return queryOptions({
    queryKey: ['clip-card', clip.run_id, clip.current_revision_id],
    queryFn: async ({ signal }) => {
      const detail = await readJson(`${clipsPath}/${encodeURIComponent(clip.run_id)}`, clipDetail, signal)
      return detail.revisions.find((item) => item.id === clip.current_revision_id) ?? null
    },
    staleTime: Infinity,
  })
}

export function reviewClip(runId: string, revision: number, action: ReviewAction) {
  return postJson(`${clipsPath}/${encodeURIComponent(runId)}/reviews`, review, { expected_revision_id: revision, action })
}

const captionCue = z.object({ start_ms: z.number().int(), end_ms: z.number().int(), text: z.string() })
const editRequest = z.object({
  id: z.number(),
  base_revision_id: z.number(),
  changes: z.record(z.string(), z.unknown()).catch({}),
  created_at: z.string(),
  revision: z.number(),
  state: z.string(),
  attempts: z.number(),
  published_revision_id: z.number().nullable(),
})
const editInputs = z.object({
  current_revision_id: revisionId,
  can_edit: z.boolean(),
  reason: z.string().nullish(),
  source_duration_ms: z.number().optional(),
  max_duration_ms: z.number().int().positive().optional(),
  allowed_layouts: z.array(z.string()).optional(),
  current_decision: z.object({
    start_ms: z.number().optional(), end_ms: z.number().optional(), caption: z.string().optional(), layout: z.string().optional(),
    title: z.string().optional(),
  }).nullish(),
  captions: z.array(captionCue).optional(),
  // The box this clip uses: its own when the owner set one for it, else its recording's.
  webcam_box: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).nullish(),
  webcam_box_scope: z.enum(['clip', 'recording']).nullish(),
  requests: z.array(editRequest),
})
const pendingEditStates = new Set(['queued', 'running'])

export type CaptionCue = z.infer<typeof captionCue>
export type EditInputs = z.infer<typeof editInputs>
export type EditRequest = z.infer<typeof editRequest>
export type EditPayload = {
  expected_revision_id: number
  start_ms?: number
  end_ms?: number
  layout?: string
  title?: string
  caption?: string
  captions?: CaptionCue[]
  notes?: string
  webcam_box?: { x: number; y: number; width: number; height: number }
}

export const isPendingEdit = (request: EditRequest) => pendingEditStates.has(request.state)

export function clipEditsQuery(runId: string) {
  return queryOptions({
    queryKey: ['clip-edits', runId],
    queryFn: ({ signal }) => readJson(`${clipsPath}/${encodeURIComponent(runId)}/edits`, editInputs, signal),
    refetchInterval: (query) => query.state.data?.requests.some(isPendingEdit) ? activeRefreshMs : false,
  })
}

export function submitEdit(runId: string, payload: EditPayload, key: string) {
  return postJson(`${clipsPath}/${encodeURIComponent(runId)}/edits`, editRequest, payload, key)
}
