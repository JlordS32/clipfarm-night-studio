import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseMutationResult } from '@tanstack/react-query'
import { CommandError, ReadError } from '../../shared/feedback'
import { operationalFields, saveSettings, settingsQuery, type OperationalSettings, type Settings } from './api'
import { editorialModels } from './models'

type SaveMutation = UseMutationResult<Settings, Error, Partial<OperationalSettings>>

const bytesPerGigabyte = 1024 ** 3
const bytesPerMegabyte = 1024 ** 2

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm">
    <span className="font-medium">{label}</span>
    {children}
    <span className="text-xs text-muted">{hint}</span>
  </label>
}

export function SettingsPage() {
  const query = useQuery(settingsQuery)
  const cache = useQueryClient()
  // Saving refreshes the settings and remounts the form, so the save state lives here.
  const save = useMutation({
    mutationFn: saveSettings,
    onSuccess: (saved) => cache.setQueryData(settingsQuery.queryKey, saved),
  })
  return (
    <section className="grid gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-muted">Changes apply to the next scan or clip job. Work already queued keeps the settings it started with.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted">Loading settings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <div className="carbon-settings">
        <SettingsForm key={JSON.stringify(query.data.operational)} current={query.data.operational} save={save} />
        <EnvironmentPanel environment={query.data.environment} />
      </div>}
    </section>
  )
}

function SettingsForm({ current, save }: { current: OperationalSettings; save: SaveMutation }) {
  const [validation, setValidation] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const number = (name: string) => Number(fields.get(name))
    const result = operationalFields.safeParse({
      editorial_enabled: fields.get('editorial_enabled') === 'on',
      default_model: fields.get('default_model'),
      manual_max_clips: number('manual_max_clips'),
      max_running_scans: number('max_running_scans'),
      max_running_prepare: number('max_running_prepare'),
      max_running_render: number('max_running_render'),
      max_running_media: number('max_running_media'),
    })
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    const changes = Object.fromEntries(Object.entries(result.data).filter(([key, value]) =>
      current[key as keyof OperationalSettings] !== value))
    if (Object.keys(changes).length > 0) save.mutate(changes)
  }

  return (
    <form className="grid gap-5" onSubmit={submit}>
      <fieldset className="panel grid gap-4">
        <legend className="px-1 font-semibold">Editorial</legend>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="editorial_enabled" className="mt-0.5 size-4" defaultChecked={current.editorial_enabled} />
          <span><span className="font-medium">Use the editorial model</span>
            <span className="block text-xs text-muted">When off, picked moments stop before the editor and no model calls are made.</span></span>
        </label>
        <Field label="Default model" hint="Preselected when you find moments. It must be available on your ChatGPT plan.">
          <select className="field mt-0" name="default_model" defaultValue={current.default_model}>
            {!editorialModels.some((model) => model.id === current.default_model) &&
              <option value={current.default_model}>{current.default_model}</option>}
            {editorialModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
          </select>
        </Field>
      </fieldset>

      <fieldset className="panel grid gap-4 sm:grid-cols-2">
        <legend className="px-1 font-semibold">Find moments</legend>
        <Field label="Moments kept per recording" hint="The strongest moments are kept, so this is also the most clips one recording can produce (1-200).">
          <input className="field mt-0" name="manual_max_clips" type="number" min={1} max={200} required defaultValue={current.manual_max_clips} />
        </Field>
        <Field label="Recordings scanned at once" hint="Scans waiting beyond this start when one finishes (1-8).">
          <input className="field mt-0" name="max_running_scans" type="number" min={1} max={8} required defaultValue={current.max_running_scans} />
        </Field>
      </fieldset>

      <fieldset className="panel grid gap-4 sm:grid-cols-3">
        <legend className="px-1 font-semibold">Clip production</legend>
        <Field label="Preparing at once" hint="Fetching, transcribing and sampling picked moments.">
          <input className="field mt-0" name="max_running_prepare" type="number" min={1} max={64} required defaultValue={current.max_running_prepare} />
        </Field>
        <Field label="Rendering at once" hint="Building vertical clips with FFmpeg.">
          <input className="field mt-0" name="max_running_render" type="number" min={1} max={64} required defaultValue={current.max_running_render} />
        </Field>
        <Field label="Media jobs in total" hint="Combined limit for preparing and rendering.">
          <input className="field mt-0" name="max_running_media" type="number" min={1} max={64} required defaultValue={current.max_running_media} />
        </Field>
      </fieldset>

      {validation && <p className="text-alert" role="alert">{validation}</p>}
      <CommandError error={save.error} />
      <div className="flex items-center gap-3">
        <button className="action primary" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save settings'}</button>
        {save.isSuccess && <p role="status" className="text-sm text-muted">Settings saved.</p>}
      </div>
    </form>
  )
}

function EnvironmentPanel({ environment }: { environment: Settings['environment'] }) {
  const rows: [string, string][] = [
    ['Database', environment.database],
    ['Backend token', environment.api_token_configured ? 'Configured' : 'Missing'],
    ['Twitch credentials', environment.twitch_credentials_configured ? 'Configured' : 'Not configured'],
    ['Artifact storage limit', `${(environment.storage_limit_bytes / bytesPerGigabyte).toFixed(1)} GB`],
    ['Upload limit', `${Math.round(environment.upload_limit_bytes / bytesPerMegabyte)} MB`],
    ['Editorial runtime', environment.editorial_runtime],
    ['Detector and ranker', `${environment.detector_id} · ${environment.ranker_id}`],
  ]
  return (
    <section className="panel grid gap-3">
      <div>
        <h2 className="font-semibold">Environment</h2>
        <p className="text-sm text-muted">Set in the backend's .env file. Edit it there and restart the backend to change these.</p>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
        {rows.map(([name, value]) => <div className="contents" key={name}><dt className="text-muted">{name}</dt><dd className="wrap-anywhere">{value}</dd></div>)}
      </dl>
    </section>
  )
}
