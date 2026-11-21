import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CommandError } from '../../shared/feedback'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { defaultEditorialModel, editorialModels, settingsQuery } from '../settings'
import { maximumNameLength, scanFields, startScan } from './api'

const modelStorageKey = 'clipfarm.model'

// The last model chosen in this browser wins; otherwise the owner's default from Settings.
function rememberedModel(fallback: string) {
  try {
    const model = localStorage.getItem(modelStorageKey)
    return model && editorialModels.some((item) => item.id === model) ? model : fallback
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
  const configuredModel = useQuery(settingsQuery).data?.operational.default_model ?? defaultEditorialModel
  const cache = useQueryClient()
  const navigate = useNavigate()
  const identity = useCommandIdentity('scan')
  const [validation, setValidation] = useState('')
  const creation = useMutation({
    mutationFn: async (payload: Parameters<typeof startScan>[0]) => startScan(payload, await identity.keyFor(payload)),
    onSuccess: (scan, payload) => {
      identity.confirmed()
      rememberModel(payload.model)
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
    <form className="panel grid gap-3" onSubmit={submit}>
      <label>Recording link<input className="field" name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" /></label>
      <label>Name <span className="text-sm text-muted">(optional)</span>
        <input className="field" name="name" maxLength={maximumNameLength} placeholder="e.g. Kai Cenat GTA RP, day 3" />
      </label>
      <label>Editorial model<select key={configuredModel} className="field" name="model" required defaultValue={rememberedModel(configuredModel)}>
        {editorialModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
      </select></label>
      <p className="-mt-1 text-xs text-muted">Chooses the cut and checks each clip. It must be available on your ChatGPT plan.</p>
      {validation && <p className="text-alert" role="alert">{validation}</p>}
      <CommandError error={creation.error} />
      <button className="action primary justify-self-start" type="submit" disabled={creation.isPending}>{creation.isPending ? 'Submitting…' : 'Find moments'}</button>
    </form>
  )
}
