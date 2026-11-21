import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../shared/api'
import { CommandError, ReadError } from '../../shared/feedback'
import { externalUrl, label, offset } from '../../shared/presentation'
import { useCommandIdentity } from '../../shared/use-command-identity'
import { recordingFields } from '../runs'
import { activeScanStates, cancelScan, maximumPicks, pickCandidates, scanQuery, scansQuery, startScan, type Candidate, type PickResult } from './api'
import { defaultEditorialModel, editorialModels, settingsQuery } from '../settings'
import { MomentPlayer } from './player'
import { production, scanLabels, strengthLabel, type Tone } from './presentation'

const modelStorageKey = 'clipfarm.model'
const pickLabels: Record<string, string> = {
  failed: 'Could not queue this moment. Select it again.',
  unknown: 'This moment is no longer available.',
}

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

function StatusPill({ text, tone }: { text: string; tone: Tone }) {
  return <span className="inline-flex items-center gap-1.5 text-sm text-muted">
    <span className="status-dot" data-tone={tone} aria-hidden="true" />{text}
  </span>
}

export function RecordingsPage() {
  const query = useQuery(scansQuery)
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
    const result = recordingFields.safeParse({ url: String(fields.get('url')).trim(), model: fields.get('model') })
    if (!result.success) {
      setValidation(result.error.issues[0].message)
      return
    }
    setValidation('')
    creation.mutate(result.data)
  }

  return (
    <section className="mx-auto grid max-w-3xl gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Find moments</h1>
        <p className="mt-1 text-muted">Paste a recording, pick the moments you like, and get clips to review.</p>
      </div>
      <form className="panel grid gap-3" onSubmit={submit}>
        <label>Recording link<input className="field" name="url" type="url" required placeholder="https://www.youtube.com/watch?v=…" /></label>
        <label>Editorial model<select key={configuredModel} className="field" name="model" required defaultValue={rememberedModel(configuredModel)}>
          {editorialModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
        </select></label>
        <p className="-mt-1 text-xs text-muted">Chooses the cut and checks each clip. It must be available on your ChatGPT plan.</p>
        {validation && <p className="text-alert" role="alert">{validation}</p>}
        <CommandError error={creation.error} />
        <button className="action primary justify-self-start" type="submit" disabled={creation.isPending}>{creation.isPending ? 'Submitting…' : 'Find moments'}</button>
      </form>
      <section>
        <h2 className="mb-2 font-semibold">Your recordings</h2>
        {query.isPending && <p role="status" className="text-muted">Loading recordings…</p>}
        {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
        {query.isSuccess && query.data.length === 0 && <p className="text-muted">No recordings yet. Paste a link above to start.</p>}
        {query.isSuccess && query.data.length > 0 && <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
          {query.data.map((scan) => <li key={scan.id}>
            <Link className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-white/[0.03]" to={`/recordings/${encodeURIComponent(scan.id)}`}>
              <span className="min-w-0 truncate font-medium">{scan.creator ?? scan.url}</span>
              <span className="text-sm text-muted">{scanLabels[scan.state] ?? label(scan.state)} · {scan.candidate_count} moments</span>
            </Link>
          </li>)}
        </ul>}
      </section>
    </section>
  )
}

export function RecordingPage() {
  const { scanId } = useParams()
  return scanId ? <RecordingDetail key={scanId} scanId={scanId} /> : null
}

function RecordingDetail({ scanId }: { scanId: string }) {
  const [selection, setSelection] = useState<number[]>([])
  const [playing, setPlaying] = useState<number>()
  const cache = useQueryClient()
  const query = useQuery(scanQuery(scanId))
  const scan = query.data
  const available = scan?.candidates.filter((item) => item.state === 'available') ?? []
  const selected = selection.filter((id) => available.some((item) => item.id === id))
  const picked = scan?.candidates.filter((item) => item.state !== 'available') ?? []
  const ready = picked.filter((item) => production(item)?.clipReady).length
  const active = scan?.candidates.find((item) => item.id === playing) ?? scan?.candidates[0]
  const update = () => Promise.all([
    cache.invalidateQueries({ queryKey: ['scans'] }),
    cache.invalidateQueries({ queryKey: ['clips'] }),
  ])
  const picks = useMutation({
    mutationFn: async (ids: number[]) => {
      await query.refetch({ throwOnError: true })
      return pickCandidates(scanId, ids)
    },
    onSuccess: () => setSelection([]),
    onSettled: update,
  })
  const cancel = useMutation({
    mutationFn: async () => {
      const latest = (await query.refetch({ throwOnError: true })).data
      if (!latest || !activeScanStates.has(latest.state)) throw new ApiError(409)
      return cancelScan(scanId)
    },
    onSettled: update,
  })
  const pending = picks.isPending || cancel.isPending
  const results = new Map(picks.data?.results.map((item) => [item.candidate_id, item]))
  const source = externalUrl(scan?.url)
  const scanning = scan !== undefined && activeScanStates.has(scan.state)
  const selectable = available.slice(0, maximumPicks)
  const allSelected = selectable.length > 0 && selected.length === selectable.length
  const complete = scan?.scan_end_ms != null && scan.scanned_through_ms >= scan.scan_end_ms

  return (
    <section className="grid gap-5">
      <Link className="text-sm text-muted hover:text-ink" to="/">← All recordings</Link>
      {query.isPending && <p role="status" className="text-muted">Loading recording…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {scan && <>
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="grid gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">{scan.creator ?? 'Recording'}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
              <StatusPill text={scanLabels[scan.state] ?? label(scan.state)} tone={scanning ? 'active' : scan.state === 'ready' ? 'live' : 'wait'} />
              {source && <a className="hover:text-ink" href={source} target="_blank" rel="noreferrer">Open recording ↗</a>}
              <span>{picked.length} picked · {ready} clip{ready === 1 ? '' : 's'} ready</span>
            </div>
          </div>
          {scanning && <button className="action" type="button" disabled={pending} onClick={() => cancel.mutate()}>Stop scan</button>}
        </header>

        {(!complete || scan.reason || scan.gaps.length > 0) && <section className="panel grid gap-2" aria-label="Scan progress">
          <span className="text-sm">Scanned {offset(scan.scanned_through_ms)}{scan.scan_end_ms !== null && ` of ${offset(scan.scan_end_ms)}`}</span>
          {scan.scan_end_ms !== null && scan.scan_end_ms > 0 && <progress className="h-1.5 w-full accent-white" aria-label="Scan progress" value={scan.scanned_through_ms} max={scan.scan_end_ms} />}
          {scan.reason && scan.state !== 'ready' && <p className="text-sm capitalize text-muted">{label(scan.reason)}</p>}
          {scan.gaps.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {scan.gaps.map((gap) => <li key={`${gap.start_ms}-${gap.end_ms}-${gap.reason}`}>Not scanned {offset(gap.start_ms)} to {offset(gap.end_ms)} · {label(gap.reason)}</li>)}
          </ul>}
        </section>}
        <CommandError error={cancel.error} />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(22rem,2fr)] lg:items-start">
          <div className="lg:sticky lg:top-4">
            <MomentPlayer recordingUrl={scan.url} moment={active} />
          </div>

          <section className="grid gap-3" aria-label="Moments">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold">Moments <span className="font-normal text-muted">({scan.candidates.length})</span></h2>
                <p className="text-xs text-muted">Click to play. Tick the ones you want as clips.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectable.length > 1 && <button className="action" type="button" disabled={pending} onClick={() =>
                  setSelection(allSelected ? [] : selectable.map((item) => item.id))}>
                  {allSelected ? 'Clear selection' : 'Select all'}
                </button>}
                <button className="action primary" type="button" disabled={pending || selected.length === 0} onClick={() => picks.mutate(selected)}>
                  {picks.isPending ? 'Creating…' : selected.length > 0 ? `Create ${selected.length} clip${selected.length === 1 ? '' : 's'}` : 'Create clips'}
                </button>
              </div>
            </div>
            <CommandError error={picks.error} />
            {scan.candidates.length === 0 && <p className="text-muted">{scanning ? 'Moments appear here as the scan finds them.' : 'No moments to show.'}</p>}
            {scan.candidates.length > 0 && <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto">
              {scan.candidates.map((item) => <MomentRow
                key={item.id} item={item} result={results.get(item.id)} checked={selected.includes(item.id)}
                active={item.id === active?.id} play={() => setPlaying(item.id)}
                disabled={pending || (!selected.includes(item.id) && selected.length >= maximumPicks)}
                toggle={() => setSelection(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])}
              />)}
            </ul>}
          </section>
        </div>
      </>}
    </section>
  )
}

function MomentRow({ item, result, checked, active, disabled, toggle, play }: {
  item: Candidate; result: PickResult | undefined; checked: boolean; active: boolean; disabled: boolean;
  toggle: () => void; play: () => void;
}) {
  const start = offset(item.start_ms)
  const status = production(item)
  const run = item.run_id ?? result?.run_id
  const pickProblem = result && item.state === 'available' ? pickLabels[result.status] : undefined

  return (
    <li className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-l-2 px-3 py-2.5 text-sm ${active ? 'border-l-white bg-white/[0.06]' : 'border-l-transparent hover:bg-white/[0.03]'}`}>
      <div className="pt-0.5">
        {item.state === 'available'
          ? <input type="checkbox" className="size-4" checked={checked} disabled={disabled} onChange={toggle} aria-label={`Select moment at ${start}`} />
          : <span className="status-dot mt-1.5" data-tone={status?.tone ?? 'neutral'} aria-hidden="true" />}
      </div>
      <div className="grid gap-0.5">
        <button type="button" className="grid gap-0.5 text-left" aria-pressed={active} aria-label={`Play moment at ${start}`} onClick={play}>
          <span className="font-medium">{start} to {offset(item.end_ms)}<span className="ml-2 font-mono text-xs text-muted">{strengthLabel(item.strength)}</span></span>
          {item.evidence.summary && <span className="text-xs text-muted">{item.evidence.summary}</span>}
        </button>
        {pickProblem && <p className="text-alert" role="status">{pickProblem}</p>}
        {item.reason && item.state === 'available' && !pickProblem && <p className="text-xs capitalize text-muted">{label(item.reason)}</p>}
        {status && <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span role="status">{status.text}</span>
          {status.clipReady && run && <Link className="font-semibold text-ink underline-offset-4 hover:underline" to={`/clips/${encodeURIComponent(run)}`}>Watch and review →</Link>}
          {!status.clipReady && run && <Link className="text-muted hover:text-ink" to={`/runs/${encodeURIComponent(run)}`}>Details</Link>}
        </div>}
      </div>
    </li>
  )
}
