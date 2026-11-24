import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'
import { readinessQueryKey } from '../../shared/backend-status'

const processesPath = '/v1/processes'
const refreshMs = 10_000

const status = z.object({
  scanners_online: z.number().int().nonnegative(),
  workers_online: z.number().int().nonnegative(),
})

export const processesQuery = queryOptions({
  queryKey: ['processes'],
  queryFn: ({ signal }) => readJson(processesPath, status, signal),
  refetchInterval: refreshMs,
})

// Readiness covers the database and schema; a 503 means migrations are missing or the API predates them.
export const readinessQuery = queryOptions({
  queryKey: readinessQueryKey,
  queryFn: ({ signal }) => readJson('/health/ready', z.object({ status: z.string() }), signal),
  refetchInterval: refreshMs,
  retry: false,
  // The backend banner explains this one.
  meta: { silentErrors: true },
})
