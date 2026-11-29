import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import { postJson, readJson } from '../../shared/api'

const archivePath = '/v1/archive'
const archivedClip = z.object({
  run_id: z.string(),
  title: z.string().nullable(),
  archived_at: z.string(),
  artifact_id: z.string().nullable(),
  size_bytes: z.number().nullable(),
  duration_ms: z.number().nullable().optional(),
  profile_id: z.string().nullable().optional(),
})
export type ArchivedClip = z.infer<typeof archivedClip>

export const archiveQuery = queryOptions({
  queryKey: ['clips', 'archive'],
  queryFn: ({ signal }) => readJson(archivePath, z.array(archivedClip), signal),
})

// Deleting a clip moves it here; it keeps its files until it is deleted for good from the archive.
export function archiveClips(runIds: string[]) {
  return postJson(archivePath, z.object({ archived: z.array(z.string()) }), { run_ids: runIds })
}

export function archiveRejected() {
  return postJson(`${archivePath}/rejected`, z.object({ archived: z.array(z.string()) }))
}

export function restoreClips(runIds: string[]) {
  return postJson(`${archivePath}/restore`, z.object({ restored: z.array(z.string()) }), { run_ids: runIds })
}
