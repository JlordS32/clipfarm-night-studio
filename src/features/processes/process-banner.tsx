import { useQuery } from '@tanstack/react-query'
import { ReadNotice } from '../../shared/feedback'
import { processesQuery } from './api'
import { useBackendDown } from './use-backend-down'

// Without a scanner or worker, requests are accepted but sit queued; say so instead of waiting silently.
export function ProcessBanner() {
  const query = useQuery(processesQuery)
  const { data } = query
  const backendDown = useBackendDown()
  // Process heartbeats mean nothing while the backend itself is down; its banner says so instead.
  if (backendDown) return null
  if (query.isError) return <div className="px-4 py-2"><ReadNotice query={query} what="scanner and worker status" /></div>
  if (!data) return null
  const missing = [
    data.scanners_online === 0 && 'scanner (new scans stay queued)',
    data.workers_online === 0 && 'worker (picked moments are not turned into clips)',
  ].filter(Boolean)
  if (missing.length === 0) return null
  return (
    <div role="alert" className="border-b border-status-wait/40 bg-status-wait/10">
      <p className="mx-auto max-w-7xl px-4 py-2 text-sm sm:px-8">
        <span className="font-medium text-status-wait">Not running:</span> {missing.join(' and ')}.
        Start the backend with <code className="font-mono">clipfarm start</code>.
      </p>
    </div>
  )
}
