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

const scanLabels: Record<string, string> = {
  queued: 'Queued', scanning: 'Scanning recording', ready: 'Awaiting your picks',
  no_candidates: 'Scan finished with no candidates', partial: 'Partial coverage',
  failed: 'Scan failed', cancelled: 'Scan cancelled',
}
const pickLabels: Record<string, string> = {
  queued: 'Clip queued', existing: 'Existing run reused', waiting: 'Waiting for queue capacity',
  failed: 'Pick failed. You can select it again.', unknown: 'Candidate no longer available',
}

export function RecordingsPage() {
  const query = useQuery(scansQuery)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const identity = useCommandIdentity('scan')
  const [validation, setValidation] = useState('')
  const creation = useMutation({
    mutationFn: async (payload: Parameters<typeof startScan>[0]) => startScan(payload, await identity.keyFor(payload)),
    onSuccess: (scan) => {
      identity.confirmed()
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
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Find moments</h1>
        <Link className="action" to="/runs">Clip a known range</Link>
      </div>
      <form className="panel grid gap-3" onSubmit={submit}>
        <label>Recording URL<input className="field" name="url" type="url" required /></label>
        <label>Model for selected clips<input className="field" name="model" required maxLength={100} /></label>
        <p className="text-sm text-muted">The scanner checks audio for candidates. You choose which moments become clips.</p>
        {validation && <p className="text-alert" role="alert">{validation}</p>}
        <CommandError error={creation.error} />
        <button className="action primary justify-self-start" type="submit" disabled={creation.isPending}>{creation.isPending ? 'Submitting…' : 'Scan recording'}</button>
      </form>
      <div className="panel">
        <h2 className="font-semibold">Recent recording scans</h2>
        {query.isPending && <p role="status">Loading recordings…</p>}
        {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
        {query.isSuccess && query.data.length === 0 && <p className="mt-2 text-muted">No recording scans yet.</p>}
        <ul className="divide-y divide-line">
          {query.data?.map((scan) => <li key={scan.id}>
            <Link className="block py-3 hover:text-violet" to={`/recordings/${encodeURIComponent(scan.id)}`}>
              <span className="block truncate">{scan.creator ?? scan.url}</span>
              <span className="text-sm text-muted">{scanLabels[scan.state] ?? label(scan.state)} · {scan.candidate_count} candidates</span>
            </Link>
          </li>)}
        </ul>
      </div>
    </section>
  )
}

export function RecordingPage() {
  const { scanId } = useParams()
  return scanId ? <RecordingDetail key={scanId} scanId={scanId} /> : null
}

function RecordingDetail({ scanId }: { scanId: string }) {
  const [selection, setSelection] = useState<number[]>([])
  const cache = useQueryClient()
  const query = useQuery(scanQuery(scanId))
  const scan = query.data
  const canCancel = scan && activeScanStates.has(scan.state)
  const selected = selection.filter((id) => scan?.candidates.some((item) => item.id === id && item.state === 'available'))
  const update = () => Promise.all([
    cache.invalidateQueries({ queryKey: ['scans'] }),
    cache.invalidateQueries({ queryKey: ['runs'] }),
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

  return (
    <section className="grid gap-4">
      <Link className="text-violet" to="/recordings">Back to recordings</Link>
      <h1 className="text-3xl font-semibold tracking-tight">{scan?.creator ?? 'Recording scan'}</h1>
      {query.isPending && <p role="status">Loading scan…</p>}
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {scan && <>
        <section className="panel grid gap-3" aria-label="Scan coverage">
          <p className="text-lg font-semibold text-cyan">{scanLabels[scan.state] ?? label(scan.state)}</p>
          {scan.reason && <p className="capitalize text-muted">{label(scan.reason)}</p>}
          <p>Scanned through {offset(scan.scanned_through_ms)}{scan.scan_end_ms !== null && ` of ${offset(scan.scan_end_ms)}`}</p>
          {scan.scan_end_ms !== null && scan.scan_end_ms > 0 && <progress className="w-full accent-violet" aria-label="Scan progress" value={scan.scanned_through_ms} max={scan.scan_end_ms} />}
          {scan.coverage.length > 0 && <p className="text-sm text-muted">Covered {scan.coverage.map(([start, end]) => `${offset(start)} to ${offset(end)}`).join(', ')}</p>}
          {scan.gaps.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {scan.gaps.map((gap) => <li key={`${gap.start_ms}-${gap.end_ms}-${gap.reason}`}>{offset(gap.start_ms)} to {offset(gap.end_ms)} · {label(gap.reason)}</li>)}
          </ul>}
          {canCancel && <button className="action justify-self-start" type="button" disabled={pending} onClick={() => cancel.mutate()}>Cancel scan</button>}
          <CommandError error={cancel.error} />
        </section>
        <section className="panel">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Candidate moments</h2>
            <button className="action primary" type="button" disabled={pending || selected.length === 0} onClick={() => picks.mutate(selected)}>
              {selected.length > 0 ? `Create clips (${selected.length})` : 'Create clips'}
            </button>
          </div>
          <CommandError error={picks.error} />
          {scan.candidates.length === 0 && <p className="mt-2 text-muted">No candidates to show.</p>}
          <ul className="mt-3 divide-y divide-line">
            {scan.candidates.map((item) => <CandidateRow
              key={item.id} item={item} result={results.get(item.id)}
              checked={selected.includes(item.id)} disabled={pending || (!selected.includes(item.id) && selected.length >= maximumPicks)}
              toggle={() => setSelection(selected.includes(item.id) ? selected.filter((id) => id !== item.id) : [...selected, item.id])}
            />)}
          </ul>
        </section>
      </>}
    </section>
  )
}

function CandidateRow({ item, result, checked, disabled, toggle }: {
  item: Candidate; result: PickResult | undefined; checked: boolean; disabled: boolean; toggle: () => void;
}) {
  const start = offset(item.start_ms)
  const end = offset(item.end_ms)
  const source = externalUrl(item.preview_url)
  const run = item.run_id ?? result?.run_id
  return (
    <li className="grid gap-2 py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label className="flex items-center gap-2 font-semibold">
          {item.state === 'available' && <input type="checkbox" checked={checked} disabled={disabled} onChange={toggle} aria-label={`Select moment at ${start}`} />}
          {start} to {end}
        </label>
        {source && <a className="text-violet" href={source} target="_blank" rel="noreferrer">Preview recording</a>}
      </div>
      {item.evidence.summary && <p className="text-muted">{item.evidence.summary}</p>}
      {result && (result.status !== 'waiting' || !run && item.state !== 'requested') && <p role="status">{pickLabels[result.status] ?? label(result.status)}</p>}
      {item.state === 'requested' && <p className="text-cyan">Waiting for queue capacity</p>}
      {item.reason && !result && item.state !== 'requested' && <p className="capitalize text-muted">{label(item.reason)}</p>}
      {run && <div className="flex flex-wrap items-center gap-3">
        <Link className="text-violet" to={`/runs/${encodeURIComponent(run)}`}>Open run</Link>
        {item.run && <span className="capitalize text-muted">{label(item.run.state)}{item.run.disposition && ` · ${label(item.run.disposition)}`}</span>}
        {item.run?.current_revision_id && <Link className="text-violet" to={`/clips/${encodeURIComponent(run)}`}>Review clip</Link>}
      </div>}
    </li>
  )
}
