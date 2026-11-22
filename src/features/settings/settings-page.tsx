import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseMutationResult } from '@tanstack/react-query'
import { CommandError, ReadError } from '../../shared/feedback'
import { operationalFields, saveSettings, settingsQuery, type OperationalSettings, type Settings } from './api'
import { modelOptions } from './models'
import { Select } from '../../shared/select'

type SaveMutation = UseMutationResult<Settings, Error, Partial<OperationalSettings>>
type LimitName = 'manual_max_clips' | 'max_running_scans' | 'max_running_prepare' | 'max_running_render' | 'max_running_media'
type Limit = { name: LimitName; label: string; hint: string; unit: string; max: number }

const bytesPerGigabyte = 1024 ** 3
const bytesPerMegabyte = 1024 ** 2
const maximumSlots = 64

// Numeric limits, grouped by section. Adding a limit is one entry here plus its field in the API schema.
const scanLimits: Limit[] = [
  { name: 'manual_max_clips', label: 'Moments kept per recording', unit: 'moments', max: 200,
    hint: 'The strongest moments are kept, so this is also the most clips one recording can produce.' },
  { name: 'max_running_scans', label: 'Recordings scanned at once', unit: 'scans', max: 8,
    hint: 'Scans beyond this wait and start when one finishes.' },
]
const productionLimits: Limit[] = [
  { name: 'max_running_prepare', label: 'Preparing at once', unit: 'jobs', max: maximumSlots,
    hint: 'Fetching, transcribing and sampling picked moments.' },
  { name: 'max_running_render', label: 'Rendering at once', unit: 'jobs', max: maximumSlots,
    hint: 'Building vertical clips with FFmpeg.' },
  { name: 'max_running_media', label: 'Media jobs in total', unit: 'jobs', max: maximumSlots,
    hint: 'Combined cap for preparing and rendering together.' },
]

function SettingsSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="settings-section">
    <header><h2>{title}</h2><p>{description}</p></header>
    <div className="settings-rows">{children}</div>
  </section>
}

// One setting: its name and hint on the left, its control on the right.
function SettingRow({ label, hint, wide = false, children }: { label: ReactNode; hint: string; wide?: boolean; children: ReactNode }) {
  return <div className="settings-row">
    <div>{label}<p>{hint}</p></div>
    <div className={wide ? 'settings-control wide' : 'settings-control'}>{children}</div>
  </div>
}

function LimitRow({ limit, value }: { limit: Limit; value: number }) {
  return <SettingRow label={<label htmlFor={limit.name}>{limit.label}</label>} hint={`${limit.hint} 1 to ${limit.max}.`}>
    <span className="settings-number">
      <input id={limit.name} name={limit.name} type="number" inputMode="numeric" min={1} max={limit.max} required defaultValue={value} />
      <span aria-hidden="true">{limit.unit}</span>
    </span>
  </SettingRow>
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
    <section className="settings-page">
      <div>
        <h1 className="text-3xl font-medium">Settings</h1>
        <p className="mt-1 text-muted">Changes apply to the next scan or clip job. Work already queued keeps the settings it started with.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted">Loading settings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        <SettingsForm key={JSON.stringify(query.data.operational)} current={query.data.operational} save={save} />
        <EnvironmentSection environment={query.data.environment} />
      </>}
    </section>
  )
}

function SettingsForm({ current, save }: { current: OperationalSettings; save: SaveMutation }) {
  const [validation, setValidation] = useState('')
  const [dirty, setDirty] = useState(false)
  const markDirty = () => setDirty(true)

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
    else setDirty(false)
  }

  const status = save.isPending ? 'Saving…' : dirty ? 'Unsaved changes' : save.isSuccess ? 'Settings saved.' : 'No unsaved changes'

  return (
    <form className="settings-form" onSubmit={submit} onInput={markDirty}>
      <SettingsSection title="Editorial" description="The model that reviews picked moments and decides the cut, layout and captions.">
        <SettingRow label={<label htmlFor="editorial_enabled">Use the editorial model</label>}
          hint="When off, picked moments stop before the editor and no model calls are made.">
          <input id="editorial_enabled" className="switch" type="checkbox" role="switch" name="editorial_enabled"
            defaultChecked={current.editorial_enabled} />
        </SettingRow>
        <SettingRow wide label={<span className="settings-label">Default model</span>}
          hint="Preselected when you find moments. It must be available on your ChatGPT plan.">
          <Select name="default_model" aria-label="Default model" defaultValue={current.default_model}
            options={modelOptions(current.default_model)} onChange={markDirty} />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title="Find moments" description="How much of each recording is kept, and how many recordings are scanned in parallel.">
        {scanLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={current[limit.name]} />)}
      </SettingsSection>

      <SettingsSection title="Clip production" description="How many picked moments are prepared and rendered at the same time. Higher values finish sooner but use more CPU.">
        {productionLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={current[limit.name]} />)}
      </SettingsSection>

      <div className="settings-savebar">
        <div className="grid gap-1">
          <p role="status" className={dirty ? 'text-status-wait' : 'text-muted'}>{status}</p>
          {validation && <p className="text-alert" role="alert">{validation}</p>}
          <CommandError error={save.error} />
        </div>
        <button className="action primary" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save settings'}</button>
      </div>
    </form>
  )
}

function EnvironmentSection({ environment }: { environment: Settings['environment'] }) {
  const configured = (value: boolean, missing: string) =>
    ({ value: value ? 'Configured' : missing, tone: value ? 'live' : 'wait' }) as const
  const rows: { name: string; value: string; tone?: 'live' | 'wait' }[] = [
    { name: 'Database', value: environment.database },
    { name: 'Backend token', ...configured(environment.api_token_configured, 'Missing') },
    { name: 'Twitch credentials', ...configured(environment.twitch_credentials_configured, 'Not configured') },
    { name: 'Artifact storage limit', value: `${(environment.storage_limit_bytes / bytesPerGigabyte).toFixed(1)} GB` },
    { name: 'Upload limit', value: `${Math.round(environment.upload_limit_bytes / bytesPerMegabyte)} MB` },
    { name: 'Editorial runtime', value: environment.editorial_runtime },
    { name: 'Detector and ranker', value: `${environment.detector_id} · ${environment.ranker_id}` },
  ]
  return (
    <SettingsSection title="Environment" description="Read-only. Set in the backend's .env file; edit it there and restart the backend to change these.">
      <dl className="settings-facts">
        {rows.map(row => <div key={row.name}><dt>{row.name}</dt>
          <dd>{row.tone && <i className="status-dot" data-tone={row.tone} />}{row.value}</dd></div>)}
      </dl>
    </SettingsSection>
  )
}
