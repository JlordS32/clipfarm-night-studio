import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'

const clipsPath = '/v1/clips'
const artifactsPath = '/v1/artifacts'
const pageSize = 24
const activeRefreshMs = 5_000
const revisionId = z.number().int().positive()
const artifactId = z.string().regex(/^[a-f0-9]{64}$/)
const clip = z.object({
  run_id: z.string().min(1),
  state: z.string(),
  disposition: z.string().nullable(),
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  created_at: z.iso.datetime({ offset: true }),
})
const clipList = z.array(clip)
const clipDetail = z.object({
  current_revision_id: revisionId,
  approved_revision_id: revisionId.nullable(),
  revisions: z.array(z.object({
    id: revisionId,
    revision: z.number().int().nonnegative(),
    artifact_id: artifactId,
  })),
})

export type Clip = z.infer<typeof clip>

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
    queryKey: ['clips', runId],
    queryFn: ({ signal }) => readJson(`${clipsPath}/${encodeURIComponent(runId)}`, clipDetail, signal),
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

export function artifactUrl(id: string) {
  return `${artifactsPath}/${id}`
}
