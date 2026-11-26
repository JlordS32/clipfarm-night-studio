import { Button } from '@/components/ui/button'
import { WorkspaceNotice } from '../../shared/feedback'
import type { useBackendStatus } from './use-backend-down'

export function BackendBanner({ state, checking, retry }: ReturnType<typeof useBackendStatus>) {
  if (!state) return null
  const action = <Button variant="outline" size="sm" type="button" disabled={checking} onClick={() => void retry()}>
    {checking ? 'Checking…' : 'Check connection'}
  </Button>
  if (state === 'check-failed') return <WorkspaceNotice label="Connection status" title="Couldn’t check the connection" tone="quiet" action={action} />
  return (
    <WorkspaceNotice label="Connection status" tone="offline" title={state === 'not-ready' ? 'ClipFarm is finishing an update' : 'ClipFarm is offline'} action={action}>
      {state === 'not-ready'
        ? <>Some features won’t work until it’s done.</>
        : <>You’re seeing the last loaded data. ClipFarm will reconnect when it’s back.</>}
    </WorkspaceNotice>
  )
}
