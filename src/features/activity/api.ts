import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'
import { statusRefreshMs } from '../../shared/presentation'

const eventsPath = '/v1/events'
// Fetch extra because routine events (claims, reservations) are hidden from the feed.
const fetchLimit = 50

const event = z.object({
  id: z.number(),
  run_id: z.string().nullable(),
  kind: z.string(),
  created_at: z.string(),
  data: z.record(z.string(), z.unknown()).catch({}),
})

export type ActivityEvent = z.infer<typeof event>

export const activityQuery = queryOptions({
  queryKey: ['activity', 'feed'],
  queryFn: ({ signal }) => readJson(`${eventsPath}?limit=${fetchLimit}`, z.array(event), signal),
  refetchInterval: statusRefreshMs,
})

const pageSize = 50

// The full history, newest first, paged by event ID.
export const activityPages = infiniteQueryOptions({
  queryKey: ['activity', 'pages'],
  initialPageParam: null as number | null,
  queryFn: ({ pageParam, signal }) => {
    const params = new URLSearchParams({ limit: String(pageSize) })
    if (pageParam !== null) params.set('before', String(pageParam))
    return readJson(`${eventsPath}?${params}`, z.array(event), signal)
  },
  getNextPageParam: (page) => page.length === pageSize ? page.at(-1)?.id : undefined,
  refetchInterval: statusRefreshMs,
})
