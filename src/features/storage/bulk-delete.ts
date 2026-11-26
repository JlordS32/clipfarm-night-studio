import { apiErrorMessage } from '../../shared/api'
import { deleteItem, type DeletableKind } from './api'

export type BulkDeletion = {
  deleted: string[]
  failed: { id: string; reason: string }[]
  reclaimedBytes: number
  deferredArtifacts: number
}

// Deletes one item at a time through the single-item route, so each deletion keeps its own checks and a failure
// leaves the rest of the batch going.
export async function deleteEach(kind: DeletableKind, ids: string[], onProgress: (done: number) => void): Promise<BulkDeletion> {
  const result: BulkDeletion = { deleted: [], failed: [], reclaimedBytes: 0, deferredArtifacts: 0 }
  for (const id of ids) {
    try {
      const deletion = await deleteItem(kind, id)
      result.deleted.push(id)
      result.reclaimedBytes += deletion.reclaimed_bytes
      result.deferredArtifacts += deletion.deferred_artifacts
    } catch (error) {
      result.failed.push({ id, reason: apiErrorMessage(error) })
    }
    onProgress(result.deleted.length + result.failed.length)
  }
  return result
}
