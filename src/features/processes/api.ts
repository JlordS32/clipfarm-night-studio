import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { readJson } from '../../shared/api'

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
