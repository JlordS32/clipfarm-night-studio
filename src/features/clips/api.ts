import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'

const clipsPath = '/v1/clips'
const artifactsPath = '/v1/artifacts'
const pageSize = 24
const activeRefreshMs = 5_000
const revisionId = z.number().int().positive()
const artifactId = z.string().regex(/^[a-f0-9]{64}$/)
const editorialDecision = z.object({
  title: z.string().optional(),
  reason: z.string().optional(),
  disposition: z.string().optional(),
  layout: z.string().optional(),
}).nullish()
const clip = z.object({
  run_id: z.string().min(1),
  state: z.string(),
  disposition: z.string().nullable(),
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  created_at: z.iso.datetime({ offset: true }),
  decision: editorialDecision,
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
  assessment: z.object({ reason: z.string().optional(), outcome: z.string().optional() }).nullish(),
})
const clipDetail = z.object({
  state: z.string(),
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  revisions: z.array(revision),
  reviews: z.array(review),
})

export type Clip = z.infer<typeof clip>
export type ClipDetail = z.infer<typeof clipDetail>
export type ReviewAction = 'approve' | 'reject' | 'changes_requested'
export const clipCompleteState = 'succeeded'

export const clipPages = infiniteQueryOptions({
  queryKey: ['clips', 'list'],
  initialPageParam: null as number | null,
  queryFn: ({ pageParam, signal }) => {
    const params = new URLSearchParams({ limit: String(pageSize) })
    if (pageParam !== null) params.set('before', String(pageParam))
    return readJson(`${clipsPath}?${params}`, clipList, signal)
  },
  getNextPageParam: (lastPage) => lastPage.length === pageSize
    ? lastPage.at(-1)?.current_revision_id
    : undefined,
  refetchInterval: activeRefreshMs,
})

export function clipQuery(runId: string) {
  return queryOptions({
    queryKey: ['clips', 'detail', runId],
    queryFn: ({ signal }) => readJson(`${clipsPath}/${encodeURIComponent(runId)}`, clipDetail, signal),
    refetchInterval: activeRefreshMs,
  })
}

export function reviewClip(runId: string, revision: number, action: ReviewAction) {
  return postJson(`${clipsPath}/${encodeURIComponent(runId)}/reviews`, review, { expected_revision_id: revision, action })
}

export function artifactUrl(id: string) {
  return `${artifactsPath}/${id}`
}
