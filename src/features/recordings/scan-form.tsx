import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CommandError, FieldError } from '../../shared/feedback'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { defaultEditorialModel, modelOptions, settingsQuery } from '../settings'
import { maximumNameLength, scanFields, startScan } from './api'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'

const modelStorageKey = 'clipfarm.model'

// The last model chosen in this browser wins; otherwise the owner's default from Settings.
function rememberedModel(fallback: string, options: ReturnType<typeof modelOptions>) {
  try {
    const model = localStorage.getItem(modelStorageKey)
    return model && options.some((item) => item.value === model) ? model : fallback
  } catch {
    return fallback
  }
}

function rememberModel(model: string) {
  try {
    localStorage.setItem(modelStorageKey, model)
  } catch {
    // The form still works without a remembered model.
  }
}

export function ScanForm() {
  const settings = useQuery(settingsQuery).data
  const configuredModel = settings?.operational.default_model ?? defaultEditorialModel
  const options = modelOptions(configuredModel, settings?.editorial_models)
  const initialModel = rememberedModel(configuredModel, options)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const identity = useCommandIdentity('scan')
  const [validation, setValidation] = useState('')
  const notify = useToast()
  const creation = useMutation({
    mutationFn: async (payload: Parameters<typeof startScan>[0]) => startScan(payload, await identity.keyFor(payload)),
    onSuccess: (scan, payload) => {
      identity.confirmed()
      rememberModel(payload.model)
      notify({ text: 'Scan queued. Moments appear as the recording is scanned.', tone: 'info' })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void navigate(`/recordings/${encodeURIComponent(scan.id)}`)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creation.isPending) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const result = scanFields.safeParse({
      url: String(fields.get('url')).trim(), model: fields.get('model'), name: name || undefined,
    })
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    creation.mutate(result.data)
  }

  return (
    <form className="scan-composer" onSubmit={submit}>
      <div className="composer-entry">
        <label className="grow min-w-0"><span className="sr-only">Recording link</span><input className="w-full" name="url" type="url" required placeholder="Paste a recording link…" /></label>
        <Button disabled={creation.isPending}>{creation.isPending ? 'Submitting…' : 'Find moments'} <span aria-hidden="true">→</span></Button>
      </div>
      <div className="composer-options"><label>Editorial model<Select key={initialModel} name="model" compact defaultValue={initialModel}
        options={options} /></label>
      <label>Name (optional)<input name="name" maxLength={maximumNameLength} placeholder="Add name" /></label></div>
      <div className="px-4 pb-3 empty:hidden"><FieldError message={validation} /></div>
      <CommandError error={creation.error} />
    </form>
  )
}
