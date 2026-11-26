import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { ReadNotice, WorkspaceNotice } from '../../shared/feedback'
import { dateLabel, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import { accountQuery, accountStates, resumableStates, resumeAccount, type ProviderAccountState } from './api'
import { Button } from '@/components/ui/button'

const accountProblems: Record<string, string> = {
  waiting_quota: 'has reached its usage limit',
  auth_required: 'needs you to sign in again',
  blocked: 'paused your clip jobs',
}
const accountFixes: Record<string, string> = {
  waiting_quota: 'Clip jobs wait until the limit resets.',
  auth_required: 'Sign in under Settings, Editorial, then resume.',
  blocked: 'Resume to carry on.',
}
// Why an account paused, for the reasons the queue records as codes. Provider messages are already sentences.
const pauseReasons: Record<string, string> = {
  ambiguous_invocation: 'A request was interrupted before it finished, so nothing was sent twice.',
  cancelled_invocation: 'A request was cancelled before it finished.',
}
const accountNames: Record<string, string> = {
  codex: 'Codex', claude: 'Claude Code', anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter', compatible: 'Your API server',
}

const loggedReasons = new Set<string>()

function pauseReason(reason: string | null | undefined) {
  if (!reason) return undefined
  if (pauseReasons[reason]) return pauseReasons[reason]
  if (!/^[a-z0-9_]+$/.test(reason)) return `${sentence(reason)}.`
  // Unrecognised codes are internal detail: traced once at debug level, not shown.
  if (!loggedReasons.has(reason)) {
    loggedReasons.add(reason)
    console.debug(`[Night Studio] ui.account.paused reason=${reason}`)
  }
  return undefined
}

export function AccountBanner() {
  const query = useQuery(accountQuery)
  const { data } = query
  return <>
    {query.isError && <div className="px-4 py-2 sm:px-8"><ReadNotice query={query} what="AI editor status" /></div>}
    {data?.editorial_enabled && accountStates(data).filter(account => resumableStates.has(account.state)).map(account =>
    <ProviderAccountBanner key={account.provider ?? 'default'} data={account} />,
    )}
  </>
}

function ProviderAccountBanner({ data }: { data: ProviderAccountState }) {
  const cache = useQueryClient()
  const notify = useToast()
  const name = data.provider ? accountNames[data.provider] ?? data.provider : 'The AI editor'
  const resume = useMutation({
    mutationFn: async () => {
      const latest = await cache.fetchQuery({ ...accountQuery, staleTime: 0 })
      const account = accountStates(latest).find(item => item.provider === data.provider)
      if (!latest.editorial_enabled || !account || !resumableStates.has(account.state) || account.active_invocations) throw new ApiError(409)
      await resumeAccount(account.provider)
    },
    onSuccess: () => notify({ text: 'Clip jobs resumed', tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error) => notify({ text: `Couldn’t resume. ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['account'] }),
      cache.invalidateQueries({ queryKey: ['runs'] }),
      cache.invalidateQueries({ queryKey: ['activity'] }),
    ]),
  })
  const busy = data.active_invocations > 0
  return (
    <WorkspaceNotice label={data.provider ? `${name} editorial account` : 'Editorial account'}
      title={`${name} ${accountProblems[data.state]}.`} action={
        <Button size="sm" variant="outline" type="button" disabled={resume.isPending || busy} onClick={() => resume.mutate()}>
          {resume.isPending ? 'Resuming…' : 'Resume'}
        </Button>
      }>
      {pauseReason(data.reason) && <>{pauseReason(data.reason)} </>}
      {accountFixes[data.state]}
      {data.reset_at && <> Expected to reset {dateLabel(data.reset_at)}.</>}
      {busy && <> You can resume once the current request finishes.</>}
    </WorkspaceNotice>
  )
}
