import { useQuery } from '@tanstack/react-query'
import { ReadNotice, WorkspaceNotice } from '../../shared/feedback'
import { processesQuery } from './api'

// Without a scanner or worker, requests are accepted but sit queued; say so instead of waiting silently.
export function ProcessBanner() {
  const query = useQuery(processesQuery)
  const { data } = query
  if (query.isError) return <div className="px-4 py-2 sm:px-8"><ReadNotice query={query} what="scanner and worker status" /></div>
  if (!data) return null
  const missing = [
    data.scanners_online === 0 && 'scanner (new scans stay queued)',
    data.workers_online === 0 && 'worker (picked moments are not turned into clips)',
  ].filter(Boolean)
  if (missing.length === 0) return null
  return (
    <WorkspaceNotice title={`Not running: ${missing.join(' and ')}.`}>
      Start the backend with <code>clipfarm start</code>.
    </WorkspaceNotice>
  )
}
