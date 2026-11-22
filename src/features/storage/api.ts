import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { deleteJson, readJson } from '../../shared/api'

const storagePath = '/v1/storage'
const bytesPerMegabyte = 1024 ** 2
const bytesPerGigabyte = 1024 ** 3

const storage = z.object({ used_bytes: z.number(), limit_bytes: z.number(), available_bytes: z.number() })
const deletion = z.object({
  deleted: z.boolean(),
  reclaimed_bytes: z.number().catch(0),
  reclaimed_artifacts: z.number().catch(0),
  deferred_artifacts: z.number().catch(0),
  run_ids: z.array(z.string()).optional(),
})

export type Deletion = z.infer<typeof deletion>
export type DeletableKind = 'clip' | 'job' | 'recording'

const deletionPaths: Record<DeletableKind, string> = { clip: '/v1/clips', job: '/v1/jobs', recording: '/v1/scans' }

export const storageQuery = queryOptions({
  queryKey: ['storage'],
  queryFn: ({ signal }) => readJson(storagePath, storage, signal),
})

export function deleteItem(kind: DeletableKind, id: string) {
  return deleteJson(`${deletionPaths[kind]}/${encodeURIComponent(id)}`, deletion)
}

export function byteLabel(bytes: number) {
  return bytes >= bytesPerGigabyte ? `${(bytes / bytesPerGigabyte).toFixed(1)} GB` : `${Math.round(bytes / bytesPerMegabyte)} MB`
}
