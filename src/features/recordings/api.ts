import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'
import { recordingFields } from '../runs'

const scansPath = '/v1/scans'
const identifier = z.string().min(1)
const time = z.number().int().nonnegative()
const maybeText = z.string().nullish()
const scan = z.object({
  id: identifier, url: z.string(), model: z.string(), state: z.string(), reason: maybeText,
  creator: maybeText, scanned_through_ms: time, scan_end_ms: time.nullable(),
})
const candidate = z.object({
  id: z.number().int().positive(), start_ms: time, end_ms: time, anchor_ms: time, strength: z.number(), state: z.string(),
  evidence: z.object({ summary: maybeText }), preview_url: maybeText, reason: maybeText,
  run_id: identifier.nullable(),
  run: z.object({ state: z.string(), disposition: maybeText, current_revision_id: z.number().nullable() }).nullable(),
})
const scanDetail = scan.extend({
  coverage: z.array(z.tuple([time, time])),
  gaps: z.array(z.object({ start_ms: time, end_ms: time, reason: z.string() })),
  candidates: z.array(candidate),
})
const pickResult = z.object({
  candidate_id: z.number(), status: z.string(), reason: maybeText, run_id: identifier.optional(),
})
const scanUrl = (id: string) => `${scansPath}/${encodeURIComponent(id)}`

export type Candidate = z.infer<typeof candidate>
export type PickResult = z.infer<typeof pickResult>
export const maximumPicks = 50
export const activeScanStates = new Set(['queued', 'scanning'])
const observingRunStates = new Set(['queued', 'running', 'waiting_quota', 'auth_required', 'blocked'])

export const scansQuery = queryOptions({
  queryKey: ['scans', 'list'],
  queryFn: ({ signal }) => readJson(scansPath, z.array(scan.extend({ candidate_count: z.number() })), signal),
  refetchInterval: statusRefreshMs,
})

export function scanQuery(id: string) {
  return queryOptions({
    queryKey: ['scans', 'detail', id],
    queryFn: ({ signal }) => readJson(scanUrl(id), scanDetail, signal),
    refetchInterval: ({ state }) => !state.data || activeScanStates.has(state.data.state) ||
      state.data.candidates.some((item) => item.state === 'requested' || (item.run && observingRunStates.has(item.run.state)))
      ? statusRefreshMs : false,
  })
}

export function startScan(payload: z.infer<typeof recordingFields>, key: string) {
  return postJson(scansPath, z.object({ id: identifier }), payload, key)
}

export function cancelScan(id: string) {
  return postJson(`${scanUrl(id)}/cancel`, z.object({ id: identifier }))
}

export function pickCandidates(id: string, ids: number[]) {
  return postJson(`${scanUrl(id)}/picks`, z.object({ results: z.array(pickResult) }), { candidate_ids: ids })
}
