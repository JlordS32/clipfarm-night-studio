import { useInfiniteQuery } from '@tanstack/react-query'
import { clipLink, clipPages, clipTitle } from '../clips'
import { recordingTitle, scanPages } from '../recordings'
import { runPages } from '../runs'
import type { ActivityEvent } from './api'

export type Owner = { id: string; title: string; to?: string }
// A recording's name can be unknown until its page of recordings loads.
export type EventOwners = { recording?: Omit<Owner, 'title'> & { title?: string }; clip?: Owner }

// Which recording and clip an event belongs to, named from the recordings, clip jobs and clips loaded so far.
// A clip job's recording comes from its origin; events for jobs not loaded yet fall back to a short job ID.
export function useActivityOwners() {
  const runs = useInfiniteQuery(runPages)
  const clips = useInfiniteQuery(clipPages)
  const scans = useInfiniteQuery(scanPages)
  const runScan = new Map<string, string>()
  const runTitle = new Map<string, Omit<Owner, 'id'>>()
  for (const run of runs.data?.pages.flat() ?? []) {
    if (run.source_metadata.origin?.scan_id) runScan.set(run.id, run.source_metadata.origin.scan_id)
    runTitle.set(run.id, {
      title: run.source_metadata.credit?.creator ? `${run.source_metadata.credit.creator} clip job` : `Clip job ${run.id.slice(0, 8)}`,
      to: `/runs/${encodeURIComponent(run.id)}`,
    })
  }
  for (const clip of clips.data?.pages.flat() ?? []) runTitle.set(clip.run_id, { title: clipTitle(clip), to: clipLink(clip) })
  const scanTitle = new Map((scans.data?.pages.flat() ?? []).map(scan => [scan.id, recordingTitle(scan)]))

  function ownersOf(event: ActivityEvent): EventOwners {
    const runId = event.run_id ?? undefined
    const scanId = (typeof event.data.scan_id === 'string' ? event.data.scan_id : undefined) ?? (runId ? runScan.get(runId) : undefined)
    const eventName = typeof event.data.name === 'string' && event.data.name ? event.data.name : undefined
    return {
      recording: scanId ? { id: scanId, title: scanTitle.get(scanId) ?? eventName, to: `/recordings/${encodeURIComponent(scanId)}` } : undefined,
      clip: runId ? { id: runId, ...(runTitle.get(runId) ?? { title: `Clip job ${runId.slice(0, 8)}`, to: `/runs/${encodeURIComponent(runId)}` }) } : undefined,
    }
  }
  return { ownersOf, failedContext: [scans, clips, runs].find(query => query.isError) }
}
