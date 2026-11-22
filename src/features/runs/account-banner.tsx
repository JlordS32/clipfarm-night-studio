import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { dateLabel, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { accountQuery, resumableStates, resumeAccount } from './api'
import { Button } from '@/components/ui/button'

const accountProblems: Record<string, string> = {
  waiting_quota: 'The editorial model is out of quota.',
  auth_required: 'The editorial model needs you to sign in again.',
  blocked: 'The editorial model is blocked.',
}
const accountFixes: Record<string, string> = {
  waiting_quota: 'Clip jobs wait until the quota resets, then resume.',
  auth_required: 'Sign in to Codex on the backend machine, then resume.',
  blocked: 'Check the backend log, then resume.',
}

// Without this, clip jobs stall silently while the model account cannot take work; say why and offer the fix.
export function AccountBanner() {
  const cache = useQueryClient()
  const notify = useToast()
  const account = useQuery(accountQuery)
  const resume = useMutation({
    mutationFn: async () => {
      const latest = await account.refetch({ throwOnError: true })
      if (!latest.data || !resumableStates.has(latest.data.state) || latest.data.active_invocations) throw new ApiError(409)
      await resumeAccount()
    },
    onSuccess: () => notify({ text: 'Editorial account resumed; waiting clip jobs are requeued.', tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error) => notify({ text: `Could not resume: ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['account'] }),
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const data = account.data
  if (!data || !data.editorial_enabled || !resumableStates.has(data.state)) return null
  const busy = data.active_invocations > 0
  return (
    <div role="alert" aria-label="Editorial account" className="border-b border-destructive/40 bg-destructive/10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 text-sm sm:px-8">
        <p>
          <span className="font-medium text-destructive">{accountProblems[data.state] ?? sentence(data.state)}</span>{' '}
          {data.reason && <>{sentence(data.reason)}. </>}
          {accountFixes[data.state]}
          {data.reset_at && <> Expected reset {dateLabel(data.reset_at)}.</>}
          {busy && <> Resume is available once {data.active_invocations} running model call{data.active_invocations === 1 ? '' : 's'} finish.</>}
        </p>
        <Button size="sm" variant="outline" type="button" disabled={resume.isPending || busy} onClick={() => resume.mutate()}>
          {resume.isPending ? 'Resuming…' : 'Resume'}
        </Button>
      </div>
    </div>
  )
}
