import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ReadError } from '../../shared/feedback'
import { apiErrorMessage } from '../../shared/api'
import { useToast } from '../../shared/use-toast'
import { operationalFields, saveSettings, settingsQuery, type OperationalSettings, type Settings } from './api'
import { modelOptions } from './models'
import { Select } from '../../shared/select'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { StorageMeter } from '../storage'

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

type FieldName = keyof OperationalSettings
// A row shows its save only while in flight or when it failed; a successful save is a toast.
type SaveState = 'saving' | { error: string }
type Commit = (name: FieldName, value: unknown) => void

function SaveStamp({ state }: { state?: SaveState }) {
  if (!state) return null
  if (state === 'saving') return <span className="settings-stamp" role="status">Saving…</span>
  return <span className="settings-stamp error" role="alert">{state.error}</span>
}

// One setting: its name and hint on the left, its control and save state on the right.
function SettingRow({ label, hint, state, wide = false, children }: {
  label: ReactNode; hint: string; state?: SaveState; wide?: boolean; children: ReactNode
}) {
  return <div className="settings-row">
    <div>{label}<p>{hint}</p></div>
    <div className={wide ? 'settings-control wide' : 'settings-control'}><SaveStamp state={state} />{children}</div>
  </div>
}

function LimitRow({ limit, value, state, schedule, flush }: {
  limit: Limit; value: number; state?: SaveState; schedule: Commit; flush: Commit
}) {
  return <SettingRow label={<label htmlFor={limit.name}>{limit.label}</label>} hint={`${limit.hint} 1 to ${limit.max}.`} state={state}>
    <span className="settings-number">
      <Input id={limit.name} name={limit.name} type="number" inputMode="numeric" min={1} max={limit.max} required defaultValue={value}
        className="h-9 w-18 text-right tabular-nums"
        aria-invalid={typeof state === 'object'}
        onChange={(event) => schedule(limit.name, event.target.valueAsNumber)}
        onBlur={(event) => flush(limit.name, event.target.valueAsNumber)} />
      <span aria-hidden="true">{limit.unit}</span>
    </span>
  </SettingRow>
}

export function SettingsPage() {
  const query = useQuery(settingsQuery)
  return (
    <section className="settings-page">
      <div>
        <h1 className="text-3xl font-medium">Settings</h1>
        <p className="mt-1 text-muted-foreground">Changes save as you make them and apply to the next scan or clip job. Work already queued keeps the settings it started with.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading settings…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        <SettingsForm current={query.data.operational} />
        <SettingsSection title="Storage" description="Space used by rendered clips and their sources. Delete clips, clip jobs or recordings to free it.">
          <div className="px-5 py-4"><StorageMeter /></div>
        </SettingsSection>
        <EnvironmentSection environment={query.data.environment} />
      </>}
    </section>
  )
}

const fieldNames: Record<FieldName, string> = {
  editorial_enabled: 'Editorial model', default_model: 'Default model', manual_max_clips: 'Moments kept per recording',
  max_running_scans: 'Recordings scanned at once', max_running_prepare: 'Preparing at once',
  max_running_render: 'Rendering at once', max_running_media: 'Media jobs in total',
}

function SettingsForm({ current }: { current: OperationalSettings }) {
  const cache = useQueryClient()
  const notify = useToast()
  const save = useMutation({
    mutationFn: saveSettings,
    onSuccess: (saved) => cache.setQueryData(settingsQuery.queryKey, saved),
  })
  const [states, setStates] = useState<Partial<Record<FieldName, SaveState>>>({})
  const timers = useRef<Partial<Record<FieldName, number>>>({})
  const setState = (name: FieldName, state?: SaveState) => setStates(previous => ({ ...previous, [name]: state }))

  // Validate one field, then save only that field; an unchanged value is not sent.
  async function commit(name: FieldName, value: unknown) {
    window.clearTimeout(timers.current[name])
    const limit = [...scanLimits, ...productionLimits].find(item => item.name === name)
    const parsed = operationalFields.shape[name].safeParse(value)
    if (!parsed.success) {
      setState(name, { error: limit ? `Use 1 to ${limit.max}.` : parsed.error.issues[0].message })
      return
    }
    if (current[name] === parsed.data) {
      setState(name, undefined)
      return
    }
    setState(name, 'saving')
    try {
      await save.mutateAsync({ [name]: parsed.data } as Partial<OperationalSettings>)
      setState(name, undefined)
      notify({ text: `Saved: ${fieldNames[name]}` })
    } catch (error) {
      setState(name, { error: apiErrorMessage(error) })
    }
  }

  // Typing waits for a pause so 35 is not saved as 3 first; leaving the field saves at once.
  function schedule(name: FieldName, value: unknown) {
    const autosaveDelayMs = 700
    window.clearTimeout(timers.current[name])
    timers.current[name] = window.setTimeout(() => void commit(name, value), autosaveDelayMs)
  }
  const flush: Commit = (name, value) => void commit(name, value)

  return (
    <form className="settings-form" onSubmit={(event) => event.preventDefault()}>
      <SettingsSection title="Editorial" description="The model that reviews picked moments and decides the cut, layout and captions.">
        <SettingRow label={<label htmlFor="editorial_enabled">Use the editorial model</label>} state={states.editorial_enabled}
          hint="When off, picked moments stop before the editor and no model calls are made.">
          <Switch id="editorial_enabled" name="editorial_enabled"
            defaultChecked={current.editorial_enabled} onCheckedChange={(checked) => flush('editorial_enabled', checked)} />
        </SettingRow>
        <SettingRow wide label={<span className="settings-label">Default model</span>} state={states.default_model}
          hint="Preselected when you find moments. It must be available on your ChatGPT plan.">
          <Select name="default_model" aria-label="Default model" defaultValue={current.default_model}
            options={modelOptions(current.default_model)} onChange={(value) => flush('default_model', value)} className="mt-0" />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title="Find moments" description="How much of each recording is kept, and how many recordings are scanned in parallel.">
        {scanLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={current[limit.name]}
          state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>

      <SettingsSection title="Clip production" description="How many picked moments are prepared and rendered at the same time. Higher values finish sooner but use more CPU.">
        {productionLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={current[limit.name]}
          state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>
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
