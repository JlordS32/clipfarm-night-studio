import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, NavLink, useLocation, useParams } from 'react-router'
import { QueryError } from '../../shared/feedback'
import { apiErrorMessage } from '../../shared/api'
import { layoutFallbackHint } from '../../shared/clip-layout'
import { useLayoutOptions } from '../layouts'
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
const sectionNames = {
  editorial: 'Editorial',
  'find-moments': 'Find moments',
  'clip-production/clip-layout': 'Clip layout',
  'clip-production/worker-limits': 'Worker limits',
  storage: 'Storage',
  environment: 'Environment',
} as const
type SectionId = keyof typeof sectionNames
const defaultSection: SectionId = 'editorial'
const productionSections = ['clip-production/clip-layout', 'clip-production/worker-limits'] as const
const legacySections = new Map<string, SectionId>([
  ['#editorial', 'editorial'], ['#scanning', 'find-moments'], ['#production', productionSections[0]],
  ['#clip-layout', productionSections[0]], ['#worker-limits', productionSections[1]],
  ['#storage', 'storage'], ['#environment', 'environment'],
])
const settingsLink = (section: SectionId) => `/settings/${section}`

function isSection(path: string | undefined): path is SectionId {
  return path !== undefined && Object.hasOwn(sectionNames, path)
}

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

function SettingsSection({ id, description, children }: { id: SectionId; description: string; children: ReactNode }) {
  return <section className="settings-section" aria-labelledby="settings-section-heading">
    <header><h2 id="settings-section-heading">{sectionNames[id]}</h2><p>{description}</p></header>
    <div className="settings-rows">{children}</div>
  </section>
}

function SettingsNavigation() {
  const sectionLink = (id: SectionId) => <NavLink to={settingsLink(id)} end>{sectionNames[id]}</NavLink>
  return <nav className="settings-nav" aria-label="Settings sections">
    <ul>
      <li>{sectionLink('editorial')}</li>
      <li>{sectionLink('find-moments')}</li>
      <li>
        <Link to={settingsLink(productionSections[0])}>Clip production</Link>
        <ul className="settings-nav-subsections">
          {productionSections.map(id => <li key={id}>{sectionLink(id)}</li>)}
          <li><NavLink to="/layouts">Custom layouts</NavLink></li>
        </ul>
      </li>
      <li>{sectionLink('storage')}</li>
      <li>{sectionLink('environment')}</li>
    </ul>
  </nav>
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
  limit: Limit; value: number; state?: SaveState; schedule: (name: LimitName, value: number) => void; flush: Commit
}) {
  return <SettingRow label={<label htmlFor={limit.name}>{limit.label}</label>} hint={`${limit.hint} 1 to ${limit.max}.`} state={state}>
    <span className="settings-number">
      <Input id={limit.name} name={limit.name} type="number" inputMode="numeric" min={1} max={limit.max} required value={Number.isNaN(value) ? '' : value}
        className="h-9 w-18 text-right tabular-nums"
        aria-invalid={typeof state === 'object'}
        onChange={(event) => schedule(limit.name, event.target.valueAsNumber)}
        onBlur={(event) => flush(limit.name, event.target.valueAsNumber)} />
      <span aria-hidden="true">{limit.unit}</span>
    </span>
  </SettingRow>
}

export function SettingsPage() {
  const { hash } = useLocation()
  const route = useParams()['*']
  const path = route?.replace(/\/+$/, '')
  const query = useQuery(settingsQuery)
  useEffect(() => {
    if (isSection(path)) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [path])
  if (!isSection(path)) {
    const section = path === 'clip-production' ? productionSections[0] : legacySections.get(hash) ?? defaultSection
    return <Navigate to={settingsLink(section)} replace />
  }
  if (route !== path) return <Navigate to={settingsLink(path)} replace />
  return (
    <section className="settings-page">
      <div>
        <h1 className="text-3xl font-medium">Settings</h1>
        <p className="mt-1 text-muted-foreground">Changes save as you make them.</p>
      </div>
      {query.isPending && <p role="status" className="text-muted-foreground">Loading settings…</p>}
      <QueryError query={query} what="settings" />
      <div className="settings-layout">
        <SettingsNavigation />
        {query.data && <div className="settings-content">
          <SettingsForm current={query.data.operational} section={path} />
          {path === 'storage' && <SettingsSection id="storage" description="Space used by rendered clips and their sources. Delete clips, clip jobs or recordings to free it.">
            <div className="px-5 py-4"><StorageMeter /></div>
          </SettingsSection>}
          {path === 'environment' && <EnvironmentSection environment={query.data.environment} />}
        </div>}
      </div>
    </section>
  )
}

const fieldNames: Record<FieldName, string> = {
  editorial_enabled: 'Editorial model', default_model: 'Default model', default_clip_layout: 'Default clip layout',
  manual_max_clips: 'Moments kept per recording',
  max_running_scans: 'Recordings scanned at once', max_running_prepare: 'Preparing at once',
  max_running_render: 'Rendering at once', max_running_media: 'Media jobs in total',
}

function SettingsForm({ current, section }: { current: OperationalSettings; section: SectionId }) {
  const layoutOptions = useLayoutOptions()
  const cache = useQueryClient()
  const notify = useToast()
  const save = useMutation({
    mutationFn: saveSettings,
    scope: { id: settingsQuery.queryKey[0] },
    onSuccess: (saved) => cache.setQueryData(settingsQuery.queryKey, saved),
  })
  const [states, setStates] = useState<Partial<Record<FieldName, SaveState>>>({})
  const [drafts, setDrafts] = useState<Partial<Record<LimitName, number>>>({})
  const pending = useRef<Partial<Record<FieldName, { value: unknown }>>>({})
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
    function finish() {
      if (limit) setDrafts(previous => previous[limit.name] === parsed.data
        ? { ...previous, [limit.name]: undefined } : previous)
      setState(name, undefined)
    }
    const earlier = pending.current[name]
    if (earlier?.value === parsed.data) return
    const saved = cache.getQueryData(settingsQuery.queryKey)?.operational ?? current
    if (!earlier && saved[name] === parsed.data) {
      finish()
      return
    }
    const request = { value: parsed.data }
    pending.current[name] = request
    setState(name, 'saving')
    try {
      await save.mutateAsync({ [name]: parsed.data } as Partial<OperationalSettings>)
      if (pending.current[name] !== request) return
      delete pending.current[name]
      finish()
      notify({ text: `Saved: ${fieldNames[name]}` })
    } catch (error) {
      if (pending.current[name] !== request) return
      delete pending.current[name]
      setState(name, { error: apiErrorMessage(error) })
    }
  }

  // Typing waits for a pause so 35 is not saved as 3 first; leaving the field saves at once.
  function schedule(name: LimitName, value: number) {
    const autosaveDelayMs = 700
    setDrafts(previous => ({ ...previous, [name]: value }))
    window.clearTimeout(timers.current[name])
    timers.current[name] = window.setTimeout(() => void commit(name, value), autosaveDelayMs)
  }
  const flush: Commit = (name, value) => void commit(name, value)

  if (section === 'storage' || section === 'environment') return null

  return (
    <form className="settings-form" onSubmit={(event) => event.preventDefault()}>
      {section === 'editorial' && <SettingsSection id="editorial" description="The model that reviews picked moments and decides the cut and captions.">
        <SettingRow label={<label htmlFor="editorial_enabled">Use the editorial model</label>} state={states.editorial_enabled}
          hint="When off, picked moments stop before the editor and no model calls are made.">
          <Switch id="editorial_enabled" name="editorial_enabled"
            checked={current.editorial_enabled} disabled={states.editorial_enabled === 'saving'}
            onCheckedChange={(checked) => flush('editorial_enabled', checked)} />
        </SettingRow>
        <SettingRow wide label={<span className="settings-label">Default model</span>} state={states.default_model}
          hint="Preselected when you find moments. It must be available on your ChatGPT plan.">
          <Select name="default_model" aria-label="Default model" value={current.default_model} disabled={states.default_model === 'saving'}
            options={modelOptions(current.default_model)} onChange={(value) => flush('default_model', value)} className="mt-0" />
        </SettingRow>
      </SettingsSection>}

      {section === 'find-moments' && <SettingsSection id={section} description="How much of each recording is kept, and how many recordings are scanned in parallel.">
        {scanLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={drafts[limit.name] ?? current[limit.name]}
          state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>}

      {section === 'clip-production/clip-layout' && <SettingsSection id={section} description="Choose a workspace default for upcoming clip renders.">
          <SettingRow wide label={<span className="settings-label">Default clip layout</span>} state={states.default_clip_layout}
            hint={current.default_clip_layout === undefined ? 'Restart ClipFarm with the updated backend to enable this setting.'
              : `Used for upcoming renders unless the recording has its own layout. ${layoutFallbackHint}`}>
            <Select name="default_clip_layout" aria-label="Default clip layout" value={current.default_clip_layout ?? 'auto'}
              disabled={current.default_clip_layout === undefined || states.default_clip_layout === 'saving'} options={layoutOptions}
              onChange={(value) => flush('default_clip_layout', value)} className="mt-0" />
          </SettingRow>
          <p className="text-sm text-muted-foreground">Want the camera somewhere else, or the minimap in a corner? <Link className="font-medium text-ink underline-offset-4 hover:underline" to="/layouts">Design your own layouts</Link>.</p>
      </SettingsSection>}
      {section === 'clip-production/worker-limits' && <SettingsSection id={section} description="Control how many clips can be prepared and rendered at once.">
          {productionLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={drafts[limit.name] ?? current[limit.name]}
            state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>}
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
    <SettingsSection id="environment" description="Read-only backend configuration.">
      <dl className="settings-facts">
        {rows.map(row => <div key={row.name}><dt>{row.name}</dt>
          <dd>{row.tone && <i className="status-dot" data-tone={row.tone} />}{row.value}</dd></div>)}
      </dl>
    </SettingsSection>
  )
}
