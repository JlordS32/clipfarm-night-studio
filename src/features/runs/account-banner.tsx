import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { ReadNotice } from '../../shared/feedback'
import { dateLabel, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { accountQuery, accountStates, resumableStates, resumeAccount, type ProviderAccountState } from './api'
import { Button } from '@/components/ui/button'

const accountProblems: Record<string, string> = {
  waiting_quota: 'is out of quota.',
  auth_required: 'needs you to sign in again.',
  blocked: 'is blocked.',
}
const accountFixes: Record<string, string> = {
  waiting_quota: 'Resume clip jobs after the quota resets.',
  auth_required: 'Open Settings → Editorial accounts for sign-in instructions, then resume.',
  blocked: 'Check the backend log, then resume.',
}
const accountNames: Record<string, string> = { codex: 'Codex', claude: 'Claude Code' }

export function AccountBanner() {
  const query = useQuery(accountQuery)
  const { data } = query
  return <>
    {query.isError && <div className="px-4 py-2"><ReadNotice query={query} what="editorial queue status" /></div>}
    {data?.editorial_enabled && accountStates(data).filter(account => resumableStates.has(account.state)).map(account =>
    <ProviderAccountBanner key={account.provider ?? 'default'} data={account} />,
    )}
  </>
}

function ProviderAccountBanner({ data }: { data: ProviderAccountState }) {
  const cache = useQueryClient()
  const notify = useToast()
  const name = data.provider ? accountNames[data.provider] ?? data.provider : 'The editorial model'
  const resume = useMutation({
    mutationFn: async () => {
      const latest = await cache.fetchQuery({ ...accountQuery, staleTime: 0 })
      const account = accountStates(latest).find(item => item.provider === data.provider)
      if (!latest.editorial_enabled || !account || !resumableStates.has(account.state) || account.active_invocations) throw new ApiError(409)
      await resumeAccount(account.provider)
    },
    onSuccess: () => notify({ text: 'Editorial account resumed. Waiting clip jobs are queued.', tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error) => notify({ text: `Could not resume: ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['account'] }),
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const busy = data.active_invocations > 0
  return (
    <div role="alert" aria-label={data.provider ? `${name} editorial account` : 'Editorial account'} className="border-b border-destructive/40 bg-destructive/10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2 text-sm sm:px-8">
        <p>
          <span className="font-medium text-destructive">{name} {accountProblems[data.state]}</span>{' '}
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
