import { useEffect, useRef, useState } from 'react'
import { defaultSourceQuality, readSourceQuality, sourceQualityHint, sourceQualityOptions } from '../../shared/source-quality'
import { Loading, SkeletonRows } from '../../shared/skeleton'
import type { ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, NavLink, useLocation, useParams } from 'react-router'
import { QueryError, ReadNotice } from '../../shared/feedback'
import { SectionErrorBoundary } from '../../shared/error-boundary'
import { apiErrorMessage } from '../../shared/api'
import { layoutFallbackHint } from '../../shared/clip-layout'
import { useLayoutOptions } from '../layouts'
import { useToast } from '../../shared/use-toast'
import { operationalFields, saveSettings, settingsQuery, type OperationalSettings, type Settings } from './api'
import { EditorialProviders } from './editorial-providers'
import { CredentialsPanel } from './credentials'
import { editorialKeyGroups, metaKeyGroups, providerKeyGroups, publishingKeyGroups, tiktokKeyGroups } from './credentials-api'
import { OwnProjectGuide, PublishingSettings, SetupGuide } from '../publishing'
import { modelSource, useEditorialModelOptions, type EditorialSource } from './models'
import { Select } from '../../shared/select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ClearClipsDialog, StorageMeter } from '../storage'

type LimitName = 'manual_max_clips' | 'max_running_scans' | 'max_running_prepare' | 'max_running_render' | 'max_running_media'
type Limit = { name: LimitName; label: string; hint: string; unit: string; max: number }

const bytesPerGigabyte = 1024 ** 3
const bytesPerMegabyte = 1024 ** 2
const maximumSlots = 64
// Three pages, each a group of related sections: what the editor and scanner do, how clips are made, and the
// machine they run on.
const pageNames = { general: 'General', clips: 'Clips', publishing: 'Publishing', system: 'System' } as const
const pageDescriptions = {
  general: 'Editorial accounts, models and recording scans.',
  clips: 'How clips are laid out and how many are made at once.',
  publishing: 'Where your approved clips are published: YouTube, TikTok, Instagram and Facebook.',
  system: 'Keys, storage and the backend this workspace runs on.',
} as const
type PageId = keyof typeof pageNames
const defaultPage: PageId = 'general'
// Older links named each section on its own page; they land on the page that now holds it.
const legacyPages = new Map<string, PageId>([
  ['editorial', 'general'], ['find-moments', 'general'], ['clip-production', 'clips'],
  ['clip-production/clip-layout', 'clips'], ['clip-production/worker-limits', 'clips'],
  ['storage', 'system'], ['environment', 'system'], ['keys', 'system'],
  ['#editorial', 'general'], ['#scanning', 'general'], ['#production', 'clips'],
  ['#clip-layout', 'clips'], ['#worker-limits', 'clips'], ['#storage', 'system'], ['#environment', 'system'],
])
const settingsLink = (page: PageId) => `/settings/${page}`

function isPage(path: string | undefined): path is PageId {
  return path !== undefined && Object.hasOwn(pageNames, path)
}

// Numeric limits, grouped by section. Adding a limit is one entry here plus its field in the API schema.
const scanLimits: Limit[] = [
  { name: 'manual_max_clips', label: 'Moments kept per recording', unit: 'moments', max: 200,
    hint: 'Caps how many clips a recording can produce.' },
  { name: 'max_running_scans', label: 'Recordings scanned at once', unit: 'scans', max: 8,
    hint: 'Extra scans wait in the queue.' },
]
const productionLimits: Limit[] = [
  { name: 'max_running_prepare', label: 'Preparing at once', unit: 'jobs', max: maximumSlots,
    hint: 'Fetching, transcribing and sampling picked moments.' },
  { name: 'max_running_render', label: 'Rendering at once', unit: 'jobs', max: maximumSlots,
    hint: 'Building vertical clips with FFmpeg.' },
  { name: 'max_running_media', label: 'Media jobs in total', unit: 'jobs', max: maximumSlots,
    hint: 'Combined cap for preparing and rendering together.' },
]

function SettingsSection({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return <section className="settings-section" aria-labelledby={`settings-${id}`}>
    <header><h2 id={`settings-${id}`}>{title}</h2>{description && <p>{description}</p>}</header>
    <div className="settings-rows">{children}</div>
  </section>
}

function SettingsNavigation() {
  return <nav className="settings-nav" aria-label="Settings sections">
    <ul>
      {(Object.keys(pageNames) as PageId[]).map((id) => <li key={id}>
        <NavLink to={settingsLink(id)} end>{pageNames[id]}</NavLink>
      </li>)}
    </ul>
  </nav>
}

type FieldName = keyof OperationalSettings
type EditorialAccess = EditorialSource
const editorialAccessOptions: { value: EditorialAccess; label: string; hint: string }[] = [
  { value: 'codex', label: 'Codex', hint: 'Codex, signed in with your ChatGPT subscription.' },
  { value: 'claude', label: 'Claude Code', hint: 'Claude Code, signed in with your Claude subscription.' },
  { value: 'api', label: 'API keys', hint: 'Your own LLM API keys, billed per token to each key.' },
]

// The choice is kept per browser, so it survives a reload before any model exists on the chosen side.
const editorialAccessKey = 'night-studio:editorial-access'

function storedAccess(): EditorialAccess | undefined {
  try {
    const value = window.localStorage.getItem(editorialAccessKey)
    return value === 'api' || value === 'codex' || value === 'claude' ? value : undefined
  } catch {
    return undefined
  }
}

function storeAccess(value: EditorialAccess) {
  try {
    window.localStorage.setItem(editorialAccessKey, value)
  } catch {
    // Without storage the choice lasts for this page only.
  }
}
// A row shows its save only while in flight or when it failed; a successful save is a toast.
type SaveState = 'saving' | { error: string }
type Commit = (name: FieldName, value: unknown) => void

function SaveStamp({ state }: { state?: SaveState }) {
  if (!state) return null
  if (state === 'saving') return <span className="settings-stamp" role="status">Saving…</span>
  return <span className="settings-stamp error" role="alert">{state.error}</span>
}

// One setting: its name and hint on the left, its control and save state on the right.
function SettingRow({ label, hint, state, wide = false, compact = false, children }: {
  label: ReactNode; hint: string; state?: SaveState; wide?: boolean; compact?: boolean; children: ReactNode
}) {
  return <div className={compact ? 'settings-row settings-row-compact' : 'settings-row'}>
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
    if (isPage(path)) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [path])
  if (!isPage(path)) {
    const page = legacyPages.get(path ?? '') ?? legacyPages.get(hash) ?? defaultPage
    return <Navigate to={settingsLink(page)} replace />
  }
  if (route !== path) return <Navigate to={settingsLink(path)} replace />
  return (
    <section className="settings-page">
      <div>
        <h1 className="text-3xl font-medium">Settings</h1>
        <p className="mt-1 text-muted-foreground">{pageDescriptions[path]}</p>
      </div>
      <QueryError query={query} what="settings" />
      <div className="settings-layout">
        <SettingsNavigation />
        {query.isPending && <Loading label="Loading settings…" className="settings-content">
          <div className="grid gap-6">
            {(path === 'general' ? [['Editorial', 2], ['Editorial accounts', 2], ['Find moments', 2]] as const
              : path === 'clips' ? [['Clip layout', 2], ['Worker limits', 3]] as const
                : path === 'publishing' ? [['YouTube channels', 2], ['Your Google project', 1]] as const
                  : [['Keys', 1], ['Storage', 1], ['Environment', 6]] as const).map(([title, count]) =>
              <SettingsSection key={title} id={title.toLowerCase().replaceAll(' ', '-')} title={title}>
                <SkeletonRows count={count} className="settings-rows" />
              </SettingsSection>)}
          </div>
        </Loading>}
        {query.data && <div className="settings-content">
          <SettingsForm current={query.data.operational} page={path}
            additionalModels={query.data.editorial_models}
            selectedRuntime={query.data.operational.editorial_runtime ?? query.data.environment.editorial_runtime} />
          {path === 'publishing' && <>
            <SettingsSection id="youtube-channels" title="YouTube channels"
              description="Each channel signs in with Google once. Approved clips are uploaded in the background, one at a time.">
              <SectionErrorBoundary what="publishing channels"><PublishingSettings /></SectionErrorBoundary>
            </SettingsSection>
            <SettingsSection id="google-project" title="Your Google project"
              description="Optional. The OAuth client of a Google Cloud project you own, so your channels upload on its own daily limit. Use a Desktop app client with the YouTube Data API enabled.">
              <OwnProjectGuide />
              <SectionErrorBoundary what="your Google project"><CredentialsPanel groups={publishingKeyGroups} /></SectionErrorBoundary>
            </SettingsSection>
            <SettingsSection id="tiktok" title="TikTok"
              description="Post approved clips to your TikTok account through your own TikTok developer app.">
              <SectionErrorBoundary what="TikTok accounts"><PublishingSettings provider="tiktok" /></SectionErrorBoundary>
              <SetupGuide provider="tiktok" />
              <SectionErrorBoundary what="your TikTok app"><CredentialsPanel groups={tiktokKeyGroups} /></SectionErrorBoundary>
            </SettingsSection>
            <SettingsSection id="meta" title="Instagram and Facebook"
              description="Post approved clips as Reels to your Facebook Pages and the Instagram professional accounts linked to them, through your own Meta app.">
              <SectionErrorBoundary what="Instagram and Facebook channels"><PublishingSettings provider="meta" /></SectionErrorBoundary>
              <SetupGuide provider="meta" />
              <SectionErrorBoundary what="your Meta app"><CredentialsPanel groups={metaKeyGroups} /></SectionErrorBoundary>
            </SettingsSection>
          </>}
          {path === 'system' && <>
            <SettingsSection id="keys" title="Keys" description="Stream provider credentials, checked with the provider before saving and stored encrypted on the backend. LLM API keys are under General, Editorial.">
              <SectionErrorBoundary what="keys"><CredentialsPanel groups={providerKeyGroups} /></SectionErrorBoundary>
            </SettingsSection>
            <SettingsSection id="storage" title="Storage" description="Space used by rendered clips and their sources. Delete clips, clip jobs or recordings to free it.">
              <div className="px-5 py-4">
                <SectionErrorBoundary what="the storage meter"><StorageMeter /></SectionErrorBoundary>
                <div className="mt-3 flex justify-end"><ClearClipsDialog /></div>
              </div>
            </SettingsSection>
            <EnvironmentSection environment={query.data.environment} />
          </>}
        </div>}
      </div>
    </section>
  )
}

const fieldNames: Record<FieldName, string> = {
  editorial_enabled: 'AI editor', editorial_naming: 'Recording names', default_model: 'Default model', default_clip_layout: 'Default clip layout',
  manual_max_clips: 'Moments kept per recording', source_quality: 'Recording quality',
  max_running_scans: 'Recordings scanned at once', max_running_prepare: 'Preparing at once',
  max_running_render: 'Rendering at once', max_running_media: 'Media jobs in total',
}

function SettingsForm({ current, page, selectedRuntime, additionalModels }: {
  current: OperationalSettings; page: PageId; selectedRuntime: string; additionalModels: Settings['editorial_models']
}) {
  const { options: layoutOptions, layouts } = useLayoutOptions(current.default_clip_layout, page === 'clips')
  const models = useEditorialModelOptions(current.default_model, additionalModels, page === 'general')
  // Where the editor runs follows the default model: api: models use the owner's LLM API keys, the rest the
  // signed-in Codex or Claude Code accounts. Switching before a model exists there only changes what is shown.
  const [access, setAccessState] = useState<EditorialAccess>(() => storedAccess() ?? modelSource(current.default_model))
  function setAccess(next: EditorialAccess) {
    setAccessState(next)
    storeAccess(next)
  }
  const accessModels = models.options.filter((option) => modelSource(option.value) === access)
  const customCount = layouts.data?.length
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

  if (page === 'system' || page === 'publishing') return null

  return (
    // A container, not a form: settings save as they change, and key forms nest inside it.
    <div className="settings-form">
      {page === 'general' && <SettingsSection id="editorial" title="Editorial">
        <SettingRow compact label={<label htmlFor="editorial_enabled">AI editor</label>} state={states.editorial_enabled}
          hint={current.editorial_enabled
            ? 'On: the AI editor chooses the cut, title and layout of each clip, and can skip weak moments.'
            : 'Off: moments you pick render as picked, with no model call. Moments from live capture wait for the editor.'}>
          <Switch id="editorial_enabled" name="editorial_enabled"
            checked={current.editorial_enabled} disabled={states.editorial_enabled === 'saving'}
            onCheckedChange={(checked) => flush('editorial_enabled', checked)} />
        </SettingRow>
        <SettingRow wide label={<span className="settings-label">Editor runs on</span>}
          hint={editorialAccessOptions.find((option) => option.value === access)?.hint ?? ''}>
          <div className="editorial-access" role="radiogroup" aria-label="Editor runs on">
            {editorialAccessOptions.map((option) => <button key={option.value} type="button" role="radio"
              aria-checked={access === option.value} onClick={() => {
                setAccess(option.value)
                const first = models.options.find((model) => modelSource(model.value) === option.value)
                if (first && modelSource(current.default_model) !== option.value) flush('default_model', first.value)
              }}>{option.label}</button>)}
          </div>
        </SettingRow>
        <SettingRow wide label={<span className="settings-label">Default model</span>} state={states.default_model}
          hint={!current.editorial_enabled ? 'Used when the AI editor is on.'
            : accessModels.length ? 'Preselected for new scans.'
              : access === 'api' ? 'Add and check an API key below to choose a model.' : 'Sign in below to choose a model.'}>
          <Select name="default_model" aria-label="Default model" value={accessModels.some((model) => model.value === current.default_model) ? current.default_model : ''}
            disabled={!current.editorial_enabled || states.default_model === 'saving' || !accessModels.length}
            options={accessModels} placeholder={accessModels.length ? 'Choose a model' : models.placeholder}
            onChange={(value) => flush('default_model', value)} className="mt-0" />
        </SettingRow>
        <SettingRow compact label={<label htmlFor="editorial_naming">Name recordings</label>} state={states.editorial_naming}
          hint={!current.editorial_enabled ? 'Recordings keep the stream’s own title while the AI editor is off.'
            : (current.editorial_naming ?? true)
              ? 'When a scan finishes, the editor names the recording from its stream title and best moments. One request per recording; names you type are kept.'
              : 'Recordings keep the stream’s own title.'}>
          <Switch id="editorial_naming" name="editorial_naming"
            checked={current.editorial_enabled && (current.editorial_naming ?? true)}
            disabled={!current.editorial_enabled || states.editorial_naming === 'saving'}
            onCheckedChange={(checked) => flush('editorial_naming', checked)} />
        </SettingRow>
      </SettingsSection>}

      {page === 'general' && access !== 'api' && <SectionErrorBoundary what="AI editor account">
        <EditorialProviders selectedRuntime={selectedRuntime} only={access} />
      </SectionErrorBoundary>}
      {page === 'general' && access === 'api' && <SettingsSection id="api-keys" title="LLM API keys"
        description="Keys for Anthropic, OpenAI, OpenRouter or a local OpenAI-compatible server. Each is checked with its provider before saving and stored encrypted on the backend.">
        <SectionErrorBoundary what="API keys"><CredentialsPanel groups={editorialKeyGroups} /></SectionErrorBoundary>
      </SettingsSection>}

      {page === 'general' && <SettingsSection id="find-moments" title="Find moments">
        <SettingRow label={<span className="settings-label">Recording quality</span>} state={states.source_quality}
          hint={current.source_quality === undefined ? 'This setting isn’t available yet.' : `Used for new recordings unless you choose another in Find moments. ${sourceQualityHint}`}>
          <Select name="source_quality" aria-label="Recording quality" value={String(current.source_quality ?? defaultSourceQuality)}
            disabled={current.source_quality === undefined || states.source_quality === 'saving'} options={sourceQualityOptions}
            onChange={(value) => flush('source_quality', readSourceQuality(value))} className="mt-0" />
        </SettingRow>
        {scanLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={drafts[limit.name] ?? current[limit.name]}
          state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>}

      {page === 'clips' && <SettingsSection id="clip-layout" title="Clip layout" description="How upcoming clips are arranged on the vertical frame.">
          <ReadNotice query={layouts} what="custom layouts" />
          <SettingRow wide label={<span className="settings-label">Default clip layout</span>} state={states.default_clip_layout}
            hint={current.default_clip_layout === undefined ? 'This setting isn’t available yet.'
              : `Used for upcoming renders unless the recording has its own layout. ${layoutFallbackHint}`}>
            <Select name="default_clip_layout" aria-label="Default clip layout" value={current.default_clip_layout ?? 'auto'}
              disabled={current.default_clip_layout === undefined || states.default_clip_layout === 'saving'} options={layoutOptions}
              onChange={(value) => flush('default_clip_layout', value)} className="mt-0" />
          </SettingRow>
          <SettingRow label={<span className="settings-label">Custom layouts</span>}
            hint={`Put the camera anywhere, add the minimap or chat, choose a title band.${customCount === undefined ? '' : customCount ? ` ${customCount} saved.` : ' None saved yet.'}`}>
            <Button asChild variant="outline"><Link to="/layouts">Manage layouts</Link></Button>
          </SettingRow>
      </SettingsSection>}
      {page === 'clips' && <SettingsSection id="worker-limits" title="Worker limits" description="How many clips can be prepared and rendered at once.">
          {productionLimits.map(limit => <LimitRow key={limit.name} limit={limit} value={drafts[limit.name] ?? current[limit.name]}
            state={states[limit.name]} schedule={schedule} flush={flush} />)}
      </SettingsSection>}
    </div>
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
    <SettingsSection id="environment" title="Environment" description="Read-only backend configuration.">
      <dl className="settings-facts">
        {rows.map(row => <div key={row.name}><dt>{row.name}</dt>
          <dd>{row.tone && <i className="status-dot" data-tone={row.tone} />}{row.value}</dd></div>)}
      </dl>
    </SettingsSection>
  )
}
