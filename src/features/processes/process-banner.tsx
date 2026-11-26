import { useQuery } from '@tanstack/react-query'
import { ReadNotice, WorkspaceNotice } from '../../shared/feedback'
import { processesQuery } from './api'

// Without a scanner or worker, requests are accepted but sit queued; say so instead of waiting silently.
export function ProcessBanner() {
  const query = useQuery(processesQuery)
  const { data } = query
  if (query.isError) return <div className="px-4 py-2 sm:px-8"><ReadNotice query={query} what="processing status" /></div>
  if (!data) return null
  const scanning = data.scanners_online === 0
  const making = data.workers_online === 0
  if (!scanning && !making) return null
  const paused = scanning && making ? 'Scanning and clip making are paused' : scanning ? 'Scanning is paused' : 'Clip making is paused'
  return (
    <WorkspaceNotice title={`${paused}.`}>
      Nothing is lost: your requests wait and start once it’s back.
    </WorkspaceNotice>
  )
}
