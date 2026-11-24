import { useQueries } from '@tanstack/react-query'
import { ApiError } from '../../shared/api'
import { externalUrl } from '../../shared/presentation'
import { jobRecordingQuery, recordingTitle, type JobRecording } from '../recordings'
import type { Run } from './api'

export function useJobRecordings(runs: Run[]) {
  const ids = [...new Set(runs.map(run => run.source_metadata.origin?.scan_id).filter(id => id !== undefined))]
  const scans = useQueries({ queries: ids.map(jobRecordingQuery) })
  return {
    recordings: new Map(scans.flatMap(({ data }) => data ? [[data.id, data] as const] : [])),
    failedRecording: scans.find(({ error }) => error && !(error instanceof ApiError && error.status === 404)),
  }
}

export function jobRecording(run: Run, scan: JobRecording | undefined) {
  const { origin, credit, video_link: videoLink } = run.source_metadata
  const moment = origin?.candidate_id != null
    ? scan?.candidates.find(candidate => candidate.id === origin.candidate_id)
    : scan?.candidates.find(candidate => candidate.run_id === run.id)
  const original = externalUrl(scan?.url) ?? externalUrl(credit?.original_url) ?? externalUrl(videoLink?.url)
  return {
    scanId: scan?.id,
    title: scan ? recordingTitle(scan) : credit?.creator?.trim() || (original ? new URL(original).hostname.replace(/^www\./, '') : 'Clip job'),
    source: externalUrl(moment?.preview_url) ?? original,
    strength: moment?.strength,
  }
}
