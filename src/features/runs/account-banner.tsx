import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, apiErrorMessage } from '../../shared/api'
import { ReadNotice, WorkspaceNotice } from '../../shared/feedback'
import { dateLabel, sentence } from '../../shared/presentation'
import { useToast } from '../../shared/use-toast'
import {
  accountQuery, accountStates, moveWaitingRuns, resumableStates, resumeAccount, type ProviderAccountState,
} from './api'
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
  ambiguous_invocation: 'A request ended without a clear result, so ClipFarm stopped rather than risk sending it twice.',
  cancelled_invocation: 'A request was cancelled before it finished.',
}
const accountNames: Record<string, string> = {
  codex: 'Codex', claude: 'Claude Code', anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter', compatible: 'Your API server',
}
const providerName = (provider?: string) => provider ? accountNames[provider] ?? provider : 'The AI editor'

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
  // The editor chosen in Settings, when it can take work that is stuck on another one.
  const chosen = data?.default_provider
  const chosenReady = Boolean(data && accountStates(data).find(account => account.provider === chosen)?.state === 'ready')
  return <>
    {query.isError && <div className="px-4 py-2 sm:px-8"><ReadNotice query={query} what="AI editor status" /></div>}
    {data?.editorial_enabled && accountStates(data)
      // An editor the owner is not using matters only while clip jobs still wait on it.
      .filter(account => resumableStates.has(account.state) && (!chosen || account.provider === chosen || (account.waiting_runs ?? 1) > 0))
      .map(account => <ProviderAccountBanner key={account.provider ?? 'default'} data={account}
        inUse={!chosen || account.provider === chosen} chosenName={providerName(chosen)}
        moveTo={chosenReady && chosen && chosen !== account.provider ? chosen : undefined} />)}
  </>
}

function ProviderAccountBanner({ data, moveTo, inUse, chosenName }: {
  data: ProviderAccountState; moveTo?: string; inUse: boolean; chosenName: string
}) {
  const cache = useQueryClient()
  const notify = useToast()
  const name = providerName(data.provider)
  const unresolved = data.unresolved_invocations ?? 0
  const waiting = data.waiting_runs
  // Waiting jobs lead the banner only for an editor the owner is not using, and only when the backend counts them.
  const aboutWaitingJobs = !inUse && waiting !== undefined
  const jobs = `${waiting} clip job${waiting === 1 ? '' : 's'} ${waiting === 1 ? 'is' : 'are'} waiting for ${name}.`
  const running = data.active_invocations - unresolved
  const refresh = () => Promise.all(['account', 'runs', 'activity'].map(key => cache.invalidateQueries({ queryKey: [key] })))
  const resume = useMutation({
    mutationFn: async () => {
      const latest = await cache.fetchQuery({ ...accountQuery, staleTime: 0 })
      const account = accountStates(latest).find(item => item.provider === data.provider)
      const stillRunning = account ? account.active_invocations - (account.unresolved_invocations ?? 0) : 0
      if (!latest.editorial_enabled || !account || !resumableStates.has(account.state) || stillRunning) throw new ApiError(409)
      await resumeAccount(account.provider, (account.unresolved_invocations ?? 0) > 0)
    },
    onSuccess: () => notify({ text: 'Clip jobs resumed', tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error) => notify({ text: `Couldn’t resume. ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: refresh,
  })
  const move = useMutation({
    mutationFn: () => moveWaitingRuns(data.provider ?? ''),
    onSuccess: ({ moved }) => notify(moved
      ? { text: `Moved ${moved} clip job${moved === 1 ? '' : 's'} to ${providerName(moveTo)}`, tone: 'info' }
      : { text: `No clip jobs could move. Jobs ${name} already started stay with it.`, tone: 'info' }),
    meta: { silentErrors: true },
    onError: (error) => notify({ text: `Couldn’t move clip jobs. ${apiErrorMessage(error)}`, tone: 'error' }),
    onSettled: refresh,
  })
  return (
    <WorkspaceNotice label={data.provider ? `${name} editorial account` : 'Editorial account'}
      title={aboutWaitingJobs ? jobs : `${name} ${accountProblems[data.state]}.`} action={<div className="flex flex-wrap gap-2">
        {moveTo && data.provider && <Button size="sm" variant="outline" type="button" disabled={move.isPending}
          onClick={() => move.mutate()}>{move.isPending ? 'Moving…' : `Use ${providerName(moveTo)} instead`}</Button>}
        <Button size="sm" variant="outline" type="button" disabled={resume.isPending || running > 0} onClick={() => resume.mutate()}>
          {resume.isPending ? 'Resuming…' : unresolved ? 'Retry and resume' : 'Resume'}
        </Button>
      </div>}>
      {aboutWaitingJobs && <>{name} {accountProblems[data.state]}, and you’re using {chosenName} now. </>}
      {pauseReason(data.reason) && <>{pauseReason(data.reason)} </>}
      {unresolved > 0 ? 'Retry to send it again and carry on.' : accountFixes[data.state]}
      {data.reset_at && <> Expected to reset {dateLabel(data.reset_at)}.</>}
      {running > 0 && <> You can resume once the current request finishes.</>}
    </WorkspaceNotice>
  )
}
