import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'

const counts = z.object({
  scans: z.number(), recordings: z.number(), covered_ms: z.number(), planned_ms: z.number(),
  candidates: z.number(), picked: z.number(), queued: z.number(), rendered: z.number(),
  reviewed: z.number(), approved: z.number(), waiting: z.number(),
})
const timing = z.object({ samples: z.number(), median_ms: z.number().nullable(), p90_ms: z.number().nullable() })
const overview = z.object({
  current: counts,
  previous: counts,
  daily: z.array(counts.extend({ date: z.iso.date() })),
  streamers: z.array(counts.extend({ profile_id: z.string().nullable(), name: z.string() })),
  scan_states: z.record(z.string(), z.number()),
  gaps: z.array(z.object({ reason: z.string(), duration_ms: z.number() })),
  stages: z.array(z.object({ stage: z.string(), failed: z.number(), retried: z.number() })),
  timings: z.record(z.string(), timing),
})

export type Overview = z.infer<typeof overview>
export type Counts = z.infer<typeof counts>

export function analyticsQuery(filters: URLSearchParams) {
  const query = filters.toString()
  return queryOptions({
    queryKey: ['analytics', query],
    queryFn: ({ signal }) => readJson(`/v1/analytics/overview?${query}`, overview, signal),
  })
}
