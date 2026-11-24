import { Button } from '@/components/ui/button'
import { WorkspaceNotice } from '../../shared/feedback'
import type { useBackendStatus } from './use-backend-down'

export function BackendBanner({ state, checking, retry }: ReturnType<typeof useBackendStatus>) {
  if (!state) return null
  const action = <Button variant="outline" size="sm" type="button" disabled={checking} onClick={() => void retry()}>
    {checking ? 'Checking…' : 'Check connection'}
  </Button>
  if (state === 'check-failed') return <WorkspaceNotice label="Backend status" title="Couldn't check backend status" tone="quiet" action={action} />
  return (
    <WorkspaceNotice label="Backend status" tone="offline" title={state === 'not-ready' ? 'Backend needs attention' : 'Backend offline'} action={action}>
      {state === 'not-ready'
        ? <>Run <code>clipfarm migrate</code>, then restart <code>clipfarm start</code>.</>
        : <>Showing last loaded data where available. Run <code>clipfarm start</code> to reconnect.</>}
    </WorkspaceNotice>
  )
}
