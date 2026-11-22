import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../shared/api'
import { CommandError } from '../../shared/feedback'
import { saveWatch, watchConfig, watchesQuery, watchTuning, type Watch, type WatchConfig } from './api'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ChevronDown } from 'lucide-react'

const tuningKeys = Object.keys(watchTuning) as (keyof typeof watchTuning)[]

export function WatchForm({ watch, close }: { watch?: Watch; close: () => void }) {
  const cache = useQueryClient()
  const [validation, setValidation] = useState('')
  const save = useMutation({
    mutationFn: async (draft: WatchConfig) => {
      const latest = await cache.fetchQuery({ ...watchesQuery, staleTime: 0 })
      if (watch) {
        const current = latest.find((entry) => entry.id === watch.id)
        if (!current || JSON.stringify(current.config) !== JSON.stringify(watch.config)) throw new ApiError(409)
        return saveWatch({ ...draft, enabled: current.enabled, candidate_enabled: current.candidate_enabled })
      }
      const channel = draft.channel_id.startsWith('@') ? draft.channel_id.toLowerCase() : draft.channel_id
      if (latest.some((entry) => entry.provider === draft.provider && entry.channel_id === channel)) throw new ApiError(409)
      return saveWatch(draft)
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['sources'] })
      close()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (save.isPending) return
    const fields = new FormData(event.currentTarget)
    const result = watchConfig.safeParse({
      provider: watch?.provider ?? fields.get('provider'),
      channel_id: watch?.channel_id ?? fields.get('channel_id'),
      creator: fields.get('creator'), model: fields.get('model'),
      allowed_categories: String(fields.get('allowed_categories')).split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      enabled: watch ? watch.enabled : fields.has('enabled'),
      candidate_enabled: watch ? watch.candidate_enabled : fields.has('candidate_enabled'),
      ...Object.fromEntries(tuningKeys.map((key) => [key, Number(fields.get(key))])),
    })
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    save.mutate(result.data)
  }

  return (
    <form className="panel grid gap-4" onSubmit={submit}>
      <h2 className="text-lg font-medium">{watch ? `Edit ${watch.config.creator}` : 'Add watch'}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>Provider<Select name="provider" defaultValue={watch?.provider ?? 'youtube'} disabled={!!watch}
          options={[{ value: 'youtube', label: 'YouTube' }, { value: 'twitch', label: 'Twitch' }]} /></label>
        <label>Channel ID or login<Input className="mt-1" name="channel_id" required maxLength={200} defaultValue={watch?.channel_id} readOnly={!!watch} /></label>
        <label>Creator<Input className="mt-1" name="creator" required maxLength={200} defaultValue={watch?.config.creator} /></label>
        <label>Model<Input className="mt-1" name="model" required maxLength={100} defaultValue={watch?.config.model} /></label>
      </div>
      <label>Allowed categories, one per line<Textarea className="mt-1 min-h-20" name="allowed_categories" defaultValue={watch?.config.allowed_categories.join('\n')} /></label>
      <Collapsible>
        <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-ink">Observation settings<ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" /></CollapsibleTrigger>
        <CollapsibleContent forceMount className="mt-3 grid gap-3 data-[state=closed]:hidden sm:grid-cols-2">
          {tuningKeys.map((key) => <label key={key}>{watchTuning[key].label}<Input className="mt-1" name={key} type="number" required
            min={watchTuning[key].min} max={watchTuning[key].max} defaultValue={watch?.config[key] ?? watchTuning[key].value} /></label>)}
        </CollapsibleContent>
      </Collapsible>
      {!watch && <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium">Initial state</legend>
        <label className="flex items-center gap-2"><Checkbox name="enabled" defaultChecked />Enable capture</label>
        <label className="flex items-center gap-2"><Checkbox name="candidate_enabled" defaultChecked />Allow new candidates</label>
      </fieldset>}
      {validation && <p className="text-destructive" role="alert">{validation}</p>}
      <CommandError error={save.error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save watch'}</Button>
        <Button variant="outline" type="button" onClick={close} disabled={save.isPending}>Close editor</Button>
      </div>
    </form>
  )
}
