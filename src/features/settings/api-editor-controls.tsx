import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CommandError } from '../../shared/feedback'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  apiUsageQuery, managedModels, probeModel, saveTokenLimit,
  type CredentialGroup, type ProbeResult, type ProviderUsage,
} from './credentials-api'

const tokens = new Intl.NumberFormat()
const dollars = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })
// Compatible servers publish no capabilities, so their models are tested before they can be chosen.
const testedGroup = 'compatible'

function spentLine(usage: ProviderUsage) {
  const spent = usage.input_tokens + usage.output_tokens
  const parts = [`${tokens.format(usage.calls)} ${usage.calls === 1 ? 'call' : 'calls'}`, `${tokens.format(spent)} tokens`]
  if (usage.cost_usd !== null) parts.push(dollars.format(usage.cost_usd))
  if (usage.monthly_token_limit !== null) parts.push(`limit ${tokens.format(usage.monthly_token_limit)}`)
  return `This month: ${parts.join(' · ')}`
}

// Spend and its monthly limit, and the paid sample-moment test, for one API provider's saved key.
export function ApiEditorControls({ group }: { group: CredentialGroup }) {
  const cache = useQueryClient()
  const notify = useToast()
  const usageQuery = useQuery(apiUsageQuery)
  const usage = usageQuery.data?.providers.find((item) => item.group === group.group)
  const discovered = managedModels(group, 'models')
  const tested = new Set(managedModels(group, 'probed').map((model) => model.id))
  const [chosen, setChosen] = useState('')
  const [result, setResult] = useState<ProbeResult>()
  const model = chosen || discovered[0]?.id || ''

  const limit = useMutation({
    mutationFn: (value: number | null) => saveTokenLimit(group.group, value),
    onSuccess: (data) => {
      cache.setQueryData(apiUsageQuery.queryKey, data)
      notify({ text: `${group.label} monthly limit saved` })
    },
  })
  const probe = useMutation({
    mutationFn: probeModel,
    onSuccess: (data) => {
      setResult(data)
      void cache.invalidateQueries({ queryKey: ['api-usage'] })
      if (data.ok) {
        void cache.invalidateQueries({ queryKey: ['secrets'] })
        void cache.invalidateQueries({ queryKey: ['settings'] })
      }
    },
  })

  function submitLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('monthly_tokens') ?? '').trim()
    limit.mutate(value ? Number(value) : null)
  }

  return <>
    <section className="credential-part" aria-label={`${group.label} spending`}>
      <h3>Spending</h3>
      {usage && <p className="text-sm">{spentLine(usage)}</p>}
      <form className="flex flex-wrap items-end gap-2" aria-label={`${group.label} monthly limit`} onSubmit={submitLimit}>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Monthly token limit</span>
          <Input key={usage?.monthly_token_limit ?? 'none'} name="monthly_tokens" type="number" inputMode="numeric" min={1}
            defaultValue={usage?.monthly_token_limit ?? ''} placeholder="No limit" className="w-44 tabular-nums" />
        </label>
        <Button type="submit" variant="outline" size="sm" disabled={limit.isPending}>{limit.isPending ? 'Saving…' : 'Save limit'}</Button>
      </form>
      <p className="text-xs text-muted-foreground">When this month’s tokens reach the limit, clip jobs wait until next month or a higher limit.</p>
      <CommandError error={limit.error} />
    </section>

    {discovered.length > 0 && <section className="credential-part" aria-label={`${group.label} model test`}>
      <h3>Test a model</h3>
      <p className="text-xs text-muted-foreground">
        {group.group === testedGroup
          ? 'Models on this server can be chosen as the editor once they pass. A test sends one small sample moment.'
          : 'Sends one small sample moment to confirm the model returns a usable edit. Billed to this key.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Select compact aria-label={`${group.label} model to test`} value={model} onChange={setChosen}
          options={discovered.map((item) => {
            // The row already names the provider, so the option shows the provider's own model name.
            const name = item.id.slice(item.id.indexOf('/') + 1)
            return { value: item.id, label: group.group === testedGroup && tested.has(item.id) ? `${name} · tested` : name }
          })} />
        <Button type="button" variant="outline" size="sm" disabled={!model || probe.isPending} onClick={() => probe.mutate(model)}>
          {probe.isPending ? 'Testing…' : 'Run paid test'}
        </Button>
      </div>
      {result && <p className="text-sm" role="status">
        <i className="status-dot mr-2" data-tone={result.ok ? 'live' : 'alert'} aria-hidden="true" />{result.message}
      </p>}
      <CommandError error={probe.error} />
    </section>}
  </>
}
