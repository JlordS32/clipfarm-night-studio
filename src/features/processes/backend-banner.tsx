import { useBackendDown } from './use-backend-down'

export function BackendBanner() {
  const state = useBackendDown()
  if (!state) return null
  return (
    <div role="alert" aria-label="Backend status" className="border-b border-destructive/40 bg-destructive/10">
      <p className="px-4 py-2 text-sm sm:px-8">
        {state === 'not-ready'
          ? <><span className="font-medium text-destructive">The backend is not ready.</span> Its database schema does not match the running code. Run <code className="font-mono">clipfarm migrate</code>, then restart <code className="font-mono">clipfarm start</code>.</>
          : <><span className="font-medium text-destructive">The ClipFarm backend is not responding.</span> Start it with <code className="font-mono">clipfarm start</code>; this page refreshes when it is back.</>}
      </p>
    </div>
  )
}
