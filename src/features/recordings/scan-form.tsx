import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { CommandError, FieldError, ReadNotice } from '../../shared/feedback'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { defaultEditorialModel, settingsQuery, useEditorialModelOptions } from '../settings'
import { maximumNameLength, scanFields, startScan } from './api'
import { Select } from '../../shared/select'
import { useToast } from '../../shared/use-toast'
import { Button } from '@/components/ui/button'

export function ScanForm() {
  const settingsRead = useQuery(settingsQuery)
  const { data: settings, isPending: loadingSettings } = settingsRead
  const configuredModel = settings?.operational.default_model ?? defaultEditorialModel
  const models = useEditorialModelOptions(configuredModel, settings?.editorial_models)
  const [selection, setSelection] = useState<string | null>(null)
  const requestedModel = selection ?? models.preferredModel
  const selectedModel = settings && models.available(requestedModel) ? requestedModel : ''
  const modelPlaceholder = settings ? models.placeholder : loadingSettings ? 'Loading default…' : 'Settings unavailable'
  const submissionModel = selectedModel || (settings?.operational.editorial_enabled === false ? configuredModel : '')
  const cache = useQueryClient()
  const navigate = useNavigate()
  const identity = useCommandIdentity('scan')
  const [validation, setValidation] = useState('')
  const notify = useToast()
  const creation = useMutation({
    mutationFn: async (payload: Parameters<typeof startScan>[0]) => startScan(payload, await identity.keyFor(payload)),
    onSuccess: (scan) => {
      identity.confirmed()
      notify({ text: 'Scan queued. Moments appear as the recording is scanned.', tone: 'info' })
      void cache.invalidateQueries({ queryKey: ['scans'] })
      void navigate(`/recordings/${encodeURIComponent(scan.id)}`)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creation.isPending || !submissionModel) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const result = scanFields.safeParse({
      url: String(fields.get('url')).trim(), model: submissionModel, name: name || undefined,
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
        <Button disabled={creation.isPending || !submissionModel}>{creation.isPending ? 'Submitting…' : 'Find moments'} <span aria-hidden="true">→</span></Button>
      </div>
      <div className="composer-options"><label>Editorial model<Select compact value={selectedModel} onChange={setSelection}
        disabled={!settings || !models.options.length} options={models.options} placeholder={modelPlaceholder} /></label>
      <label>Name (optional)<input name="name" maxLength={maximumNameLength} placeholder="Add name" /></label></div>
      <div className="grid gap-2 px-4 pb-3 empty:hidden">
        <ReadNotice query={settingsRead} what="scan defaults" />
        <ReadNotice query={models.status} what="available editorial models" />
        <FieldError message={validation} />
      </div>
      <CommandError error={creation.error} />
    </form>
  )
}
