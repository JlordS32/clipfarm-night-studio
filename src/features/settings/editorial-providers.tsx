import { useState } from 'react'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import { RefreshCw } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { CommandError, QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { accountQuery } from '../runs'
import { AccountProfileDialog, LoginCommand } from './account-profile-dialog'
import { ProviderUsage } from './provider-usage'
import codexMark from './brand/codex.png'
import claudeMark from './brand/claude.png'
import { checkEditorialProvider, editorialProvidersQuery, switchEditorialProfile,
  type CredentialMode, type EditorialProvider } from './editorial-api'

const providerBrands = {
  codex: { name: 'Codex', mark: codexMark },
  claude: { name: 'Claude Code', mark: claudeMark },
} as const
const planNames = new Map([
  ['chatgpt', 'ChatGPT'], ['free', 'Claude Free'], ['pro', 'Claude Pro'],
  ['max', 'Claude Max'], ['team', 'Claude Team'], ['enterprise', 'Claude Enterprise'],
])
const queueLabels = new Map([
  ['waiting_quota', 'Clip jobs wait until the usage limit resets.'],
  ['auth_required', 'Clip jobs wait until you sign in again.'], ['blocked', 'Clip jobs are paused. Resume them from the banner above.'],
])
const checkHints = new Map([
  ['invalid_credential_config', 'This account isn’t set up correctly. Sign in again.'],
  ['probe_timeout', 'The check took too long. Try again.'],
])

function loginStatus(provider: EditorialProvider) {
  if (provider.error_code === 'cli_unavailable') return { label: 'Not installed', tone: 'alert' }
  if (provider.signed_in === null) return { label: 'Status unavailable', tone: 'wait' }
  if (!provider.signed_in) return { label: 'Signed out', tone: 'wait' }
  const plan = provider.plan_type ? planNames.get(provider.plan_type) : undefined
  return { label: plan ? `Signed in to ${plan}` : 'Signed in', tone: 'live' }
}

function ProviderRow({ provider, selectedRuntime, accountState, editorialEnabled }: {
  provider: EditorialProvider; selectedRuntime: string; accountState?: string; editorialEnabled?: boolean
}) {
  const cache = useQueryClient()
  const [switchTarget, setSwitchTarget] = useState<CredentialMode | null>(null)
  const update = useMutation({
    mutationFn: (action: 'check' | CredentialMode) => action === 'check'
      ? checkEditorialProvider(provider.provider) : switchEditorialProfile(provider.provider, action),
    onMutate: () => cache.cancelQueries({ queryKey: editorialProvidersQuery.queryKey }),
    onSuccess: (updated, action) => {
      cache.setQueryData(editorialProvidersQuery.queryKey, current =>
        current && { providers: current.providers.map(item => item.provider === updated.provider ? updated : item) })
      if (action !== 'check') {
        setSwitchTarget(null)
        void cache.resetQueries({ queryKey: ['editorial-usage', updated.provider] })
      }
    },
  })
  const { name, mark } = providerBrands[provider.provider]
  const login = loginStatus(provider)
  const profile = provider.credential_mode === 'dedicated' ? 'Separate ClipFarm account' : 'Shared terminal account'
  const isDefault = provider.runtimes.includes(selectedRuntime)
  const editor = isDefault ? 'Default editor'
    : provider.runtimes.length === 0 ? 'Editing unavailable' : null
  const queue = isDefault && editorialEnabled ? undefined : queueLabels.get(accountState ?? provider.admission?.state ?? '')
  const hint = provider.error_code && checkHints.get(provider.error_code)
  const checking = update.isPending && update.variables === 'check'
  const switching = update.isPending && update.variables !== 'check'
  return (
    <li className="settings-row editorial-account-row">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <div className="editorial-account-mark">
            <img src={mark} alt="" width="24" height="24" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="settings-label">{name}</h3>
              {editor && <span className="text-xs text-muted-foreground">{editor}</span>}
            </div>
            <div className="mt-1 text-sm text-muted-foreground">{profile}</div>
          </div>
        </div>
        {provider.cli_version && !provider.version_matches && <p>This version isn’t supported yet. ClipFarm works with {provider.pinned_cli_version}.</p>}
        {queue && <p>{queue}</p>}
        {hint && <p>{hint}</p>}
        {provider.signed_in === false && <details className="mt-2 text-sm text-muted-foreground">
          <summary className="w-fit cursor-pointer text-foreground">Sign-in instructions</summary>
          <p>Run from the ClipFarm backend folder.</p>
          <LoginCommand provider={provider.provider} mode={provider.credential_mode} />
        </details>}
      </div>
      <div className="settings-control flex-wrap">
        <div role="status" className="inline-flex items-center gap-2 text-sm"
          title={`Checked ${dateLabel(provider.checked_at)}${provider.cli_version ? ` · CLI ${provider.cli_version}` : ''}`}>
          <span className="status-dot" data-tone={login.tone} aria-hidden="true" />{checking ? 'Checking…' : login.label}
        </div>
        {provider.signed_in && provider.version_matches && (provider.provider === 'codex' || provider.runtimes.length > 0) &&
          <ProviderUsage key={provider.credential_mode} provider={provider.provider} name={name} mode={provider.credential_mode} />}
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Check status for ${name}`} title="Check status"
          disabled={update.isPending} onClick={() => update.mutate('check')}>
          <RefreshCw aria-hidden="true" />
        </Button>
        <AccountProfileDialog provider={provider} name={name} target={switchTarget} pending={switching} checking={checking}
          error={update.variables !== 'check' ? update.error : null}
          onOpenChange={(open) => {
            if (update.isPending) return
            update.reset()
            setSwitchTarget(open ? (provider.credential_mode === 'shared' ? 'dedicated' : 'shared') : null)
          }}
          onSwitch={(mode) => update.mutate(mode)} />
      </div>
      {update.isError && update.variables === 'check' && <div className="col-span-full"><CommandError error={update.error} /></div>}
    </li>
  )
}

// The sign-in for the one subscription the editor runs on.
export function EditorialProviders({ selectedRuntime, only }: { selectedRuntime: string; only: 'codex' | 'claude' }) {
  const query = useQuery(editorialProvidersQuery)
  const accounts = useQuery(accountQuery)
  return (
    <section className="settings-section" aria-labelledby="settings-editorial-accounts">
      <header>
        <h2 id="settings-editorial-accounts">{only === 'claude' ? 'Claude Code account' : 'Codex account'}</h2>
      </header>
      {query.isPending && <Loading label="Checking editorial accounts…"><SkeletonRows count={2} className="settings-rows" /></Loading>}
      <QueryError query={query} what="AI editor accounts" />
      {query.data?.providers.length === 0 && <p className="text-sm text-muted-foreground">No editorial providers are configured.</p>}
      {query.data && query.data.providers.length > 0 && <ul className="settings-rows">
        {query.data.providers.filter(provider => provider.provider === only).map(provider => <ProviderRow key={provider.provider} provider={provider}
          selectedRuntime={selectedRuntime} editorialEnabled={accounts.data?.editorial_enabled}
          accountState={accounts.data?.providers?.find(account => account.provider === provider.provider)?.state} />)}
      </ul>}
    </section>
  )
}
