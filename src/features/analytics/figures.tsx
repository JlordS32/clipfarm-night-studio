import { useState, type ReactNode } from 'react'
import { Loading, Skeleton, SkeletonRows } from '../../shared/skeleton'
import { Link } from 'react-router'
import { Table, TableBody, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { ProfileAvatar } from '../streamers'
import { Select } from '../../shared/select'
import type { Counts, Overview } from './api'

type Profile = { id: string; avatar_url?: string | null; provider?: string | null }

const hourMs = 3_600_000
const minuteMs = 60_000
const secondMs = 1000
const denseDayCount = 90
const integer = new Intl.NumberFormat()
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 })
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const cards = [
  ['recordings', 'Recordings with results'],
  ['covered_ms', 'Hours analyzed'],
  ['picked', 'Candidates picked'],
  ['rendered', 'Clips rendered'],
  ['approved', 'Currently approved'],
] as const
const funnel = [
  ['candidates', 'Candidates'], ['picked', 'Picked'], ['queued', 'Admitted picks'],
  ['rendered', 'Rendered clips'], ['reviewed', 'Reviewed'], ['approved', 'Approved'],
] as const
const metricOptions = [
  { value: 'recordings', label: 'Recordings' }, { value: 'picked', label: 'Picks' },
  { value: 'rendered', label: 'Rendered clips' }, { value: 'approved', label: 'Current approvals' },
]
const sortOptions = [
  { value: 'yield', label: 'Approvals per covered hour' }, { value: 'approved', label: 'Approvals' },
  { value: 'coverage', label: 'Covered hours' }, { value: 'name', label: 'Name' },
]
const timingLabels = {
  pick_to_queue: 'Pick to queue',
  first_render: 'Run to first render',
  first_review: 'Render to first review',
  scan_elapsed: 'Scan processing time',
} as const

function rate(numerator: number, denominator: number) {
  return denominator ? percent.format(numerator / denominator) : '—'
}

function duration(ms: number | null) {
  if (ms === null) return '—'
  if (ms >= hourMs) return `${decimal.format(ms / hourMs)} h`
  if (ms >= minuteMs) return `${decimal.format(ms / minuteMs)} min`
  return `${decimal.format(ms / secondMs)} s`
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="analytics-panel">
    <h2>{title}</h2>
    {children}
  </section>
}

function MetricTable({ headings, children }: { headings: string[]; children: ReactNode }) {
  return <div className="analytics-table-wrap" tabIndex={0} role="region" aria-label={headings[0] + ' metrics'}>
    <Table className="analytics-table">
      <TableHeader><TableRow>{headings.map((name) =>
        <TableHead key={name} scope="col">{name}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  </div>
}

function trendDate(day: string) {
  return shortDate.format(new Date(day))
}

function Trend({ daily }: { daily: Overview['daily'] }) {
  const [metric, setMetric] = useState<'recordings' | 'picked' | 'rendered' | 'approved'>('rendered')
  const peak = Math.max(2, ...daily.map((day) => day[metric]))
  const tickStep = Math.ceil(peak / 2)
  const ceiling = tickStep * 2
  const ticks = [ceiling, tickStep, 0]
  const last = daily.at(-1)
  return <Panel title="Recording timeline">
    <div className="analytics-plot-controls">
    <p>Grouped by recording scan date</p>
    <Select aria-label="Chart metric" compact className="max-w-48" value={metric} options={metricOptions}
      onChange={(value) => {
        if (value === 'recordings' || value === 'picked' || value === 'rendered' || value === 'approved') setMetric(value)
      }} />
    </div>
    <div className="analytics-plot" aria-hidden="true">
      <div className="analytics-ticks">{ticks.map((tick) => <span key={tick}>{integer.format(tick)}</span>)}</div>
      <div className="analytics-guides">{ticks.map((tick) => <span key={tick} />)}</div>
      <div className="analytics-bars" data-dense={daily.length > denseDayCount}>
        {daily.map((day) => <div key={day.date} className="analytics-day" title={`${day.date} · ${integer.format(day[metric])}`}>
          <span style={{ height: `${day[metric] / ceiling * 100}%` }} />
        </div>)}
      </div>
    </div>
    <div className="analytics-dates">
      <span>{daily[0] && trendDate(daily[0].date)}</span>
      <span>{last && trendDate(last.date)}</span>
    </div>
    <details className="analytics-values">
      <summary className="cursor-pointer">Show daily values</summary>
      <MetricTable headings={['Scan date', 'Count']}>
        {daily.map((day) => <tr key={day.date}><td>{day.date}</td><td>{integer.format(day[metric])}</td></tr>)}
      </MetricTable>
    </details>
  </Panel>
}

function streamerYield(row: Counts) {
  return row.covered_ms ? row.approved * hourMs / row.covered_ms : null
}

function Streamers({ streamers, profiles }: { streamers: Overview['streamers']; profiles: Profile[] }) {
  const [sort, setSort] = useState('yield')
  const byId = new Map(profiles.map((profile) => [profile.id, profile]))
  const bestYield = Math.max(0, ...streamers.map((row) => streamerYield(row) ?? 0))
  const rows = [...streamers].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name)
    if (sort === 'approved') return b.approved - a.approved
    if (sort === 'coverage') return b.covered_ms - a.covered_ms
    return (streamerYield(b) ?? -1) - (streamerYield(a) ?? -1)
  })
  return <Panel title="Streamer performance">
    {rows.length ? <>
      <div className="analytics-inline-control mb-2"><span>Sort by</span>
        <Select aria-label="Sort streamers by" compact className="max-w-60" value={sort} options={sortOptions} onChange={setSort} />
      </div>
      <MetricTable headings={['Streamer', 'Covered hours', 'Candidates / h', 'Pick rate', 'Rendered', 'Approved', 'Approvals / h']}>
        {rows.map((row) => {
          const yieldPerHour = streamerYield(row)
          return <tr key={row.profile_id ?? ''}>
            <td>{row.profile_id
              ? <Link className="analytics-streamer" to={`/streamers/${encodeURIComponent(row.profile_id)}`}>
                  <ProfileAvatar name={row.name} url={byId.get(row.profile_id)?.avatar_url} platform={byId.get(row.profile_id)?.provider} />
                  <span>{row.name}</span>
                </Link>
              : <span className="analytics-streamer text-muted-foreground">{row.name}</span>}</td>
            <td>{decimal.format(row.covered_ms / hourMs)}</td>
            <td>{row.covered_ms ? decimal.format(row.candidates * hourMs / row.covered_ms) : '—'}</td>
            <td>{rate(row.picked, row.candidates)} ({row.picked}/{row.candidates})</td>
            <td>{integer.format(row.rendered)}</td><td>{integer.format(row.approved)}</td>
            <td><span className="analytics-yield">
              {yieldPerHour !== null && bestYield > 0 && <span className="analytics-yield-bar" data-best={yieldPerHour === bestYield ? 'true' : undefined}
                aria-hidden="true"><span style={{ width: `${yieldPerHour / bestYield * 100}%` }} /></span>}
              {yieldPerHour === null ? '—' : decimal.format(yieldPerHour)}
            </span></td>
          </tr>
        })}
      </MetricTable>
    </> : <p className="text-sm text-muted-foreground">No streamer data for these filters.</p>}
  </Panel>
}

// One sentence on what the period produced and which streamer yields best, read before any table.
function Finding({ data }: { data: Overview }) {
  const { current } = data
  if (!current.scans) return null
  const best = [...data.streamers].filter((row) => row.covered_ms > 0 && row.approved > 0)
    .sort((a, b) => (streamerYield(b) ?? 0) - (streamerYield(a) ?? 0))[0]
  return <p className="analytics-finding">
    <strong>{integer.format(current.approved)}</strong> clips approved from <strong>{decimal.format(current.covered_ms / hourMs)} h</strong> of streams
    {best && <> · best yield <strong>{best.name}</strong>, {decimal.format(streamerYield(best) ?? 0)} approvals per hour</>}
  </p>
}

// Each stage as a bar against the candidates found, with the share kept from the stage before.
function Funnel({ current }: { current: Counts }) {
  const top = Math.max(1, current.candidates)
  return <ol className="analytics-funnel">{funnel.map(([key, label], index) => {
    const previous = index ? current[funnel[index - 1][0]] : undefined
    return <li key={key} data-final={key === 'approved' ? 'true' : undefined}>
      <div className="analytics-funnel-label">
        <span>{label}</span>
        <span className="analytics-funnel-step">{previous === undefined ? '' : rate(current[key], previous)}</span>
        <strong>{integer.format(current[key])}</strong>
      </div>
      <span className="analytics-funnel-bar" aria-hidden="true"><span style={{ width: `${current[key] / top * 100}%` }} /></span>
    </li>
  })}</ol>
}

const stateTones: Record<string, string> = { ready: 'live', scanning: 'active', queued: 'wait', partial: 'wait', failed: 'alert' }

export function DashboardSkeleton() {
  return <Loading label="Loading analytics…">
    <div className="grid gap-4">
      <div className="analytics-metrics">{cards.map(([key, label]) => <div key={key}>
        <span className="text-xs text-muted-foreground">{label}</span>
        <Skeleton className="my-2 h-7 w-16" /><Skeleton className="h-3 w-3/4" />
      </div>)}</div>
      <div className="analytics-overview">
        <Panel title="Daily trend"><Skeleton className="analytics-plot" /></Panel>
        <Panel title="Scan-to-approval funnel"><SkeletonRows count={3} /></Panel>
      </div>
      <Panel title="Streamers"><SkeletonRows /></Panel>
    </div>
  </Loading>
}

export function DashboardFigures({ data, profiles }: { data: Overview; profiles: Profile[] }) {
  const { current, previous } = data
  return <>
    {!current.scans && <p role="status" className="analytics-empty">No recording scans match these filters.</p>}
    <Finding data={data} />
    <dl className="analytics-metrics">
      {cards.map(([key, label]) => {
        const format = key === 'covered_ms'
          ? (value: number) => decimal.format(value / hourMs)
          : (value: number) => integer.format(value)
        const delta = current[key] - previous[key]
        const change = previous[key] === 0 && current[key] > 0 ? 'New this period'
          : delta === 0 ? 'No change vs prior period'
          : `${delta > 0 ? '+' : '−'}${format(Math.abs(delta))} vs prior period`
        const direction = previous[key] === 0 || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down'
        return <div key={key} className={key === 'approved' ? 'analytics-lead' : undefined}>
          <dt>{label}</dt>
          <dd>{format(current[key])}</dd>
          <dd className="analytics-delta" data-direction={direction}>{change}</dd>
        </div>
      })}
    </dl>
    <div className="analytics-overview">
      <Trend daily={data.daily} />
      <Panel title="Scan-to-approval funnel">
        <Funnel current={current} />
        <dl className="analytics-rates">
          <div><dt>Pick rate</dt><dd>{rate(current.picked, current.candidates)}</dd></div>
          <div><dt>Approval rate</dt><dd>{rate(current.approved, current.reviewed)}</dd></div>
        </dl>
        <p className="analytics-note">Picks and reviews follow their scan. Shared runs count once per group.</p>
      </Panel>
    </div>
    <Streamers streamers={data.streamers} profiles={profiles} />
    <div className="analytics-operations">
      <Panel title="Scan coverage">
        {current.planned_ms > 0 && <meter className="analytics-coverage" aria-label="Share of planned recording time analyzed"
          min={0} max={current.planned_ms} value={Math.min(current.covered_ms, current.planned_ms)} />}
        <p className="text-sm">{duration(current.covered_ms)} analyzed of {duration(current.planned_ms)} planned ({rate(current.covered_ms, current.planned_ms)})</p>
        <ul className="my-3 grid gap-1 text-sm">
          {Object.entries(data.scan_states).map(([state, count]) =>
            <li key={state} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 capitalize"><span className="status-dot" data-tone={stateTones[state] ?? 'neutral'} aria-hidden="true" />{state.replaceAll('_', ' ')}</span>
              {integer.format(count)}
            </li>)}
        </ul>
        <h3 className="text-sm font-medium">Recorded gaps</h3>
        {data.gaps.length ? <ul className="mt-1 grid gap-1 text-sm">
          {data.gaps.map((gap) => <li key={gap.reason} className="flex justify-between">
            <span className="capitalize">{gap.reason.replaceAll('_', ' ')}</span>{duration(gap.duration_ms)}
          </li>)}
        </ul> : <p className="mt-1 text-sm text-muted-foreground">No recorded gaps.</p>}
        <Link className="mt-3 inline-block text-sm underline" to="/recordings">Open recordings</Link>
      </Panel>
      <Panel title="Processing and review">
        <p className="mb-3 text-sm">{integer.format(current.waiting)} picks awaiting queue capacity in this cohort</p>
        <MetricTable headings={['Interval', 'Samples', 'Median', 'p90']}>
          {Object.entries(timingLabels).map(([key, label]) => {
            const value = data.timings[key]
            return <tr key={key}><td>{label}</td><td>{value.samples}</td><td>{duration(value.median_ms)}</td><td>{duration(value.p90_ms)}</td></tr>
          })}
        </MetricTable>
        {data.stages.length > 0 && <div className="mt-3"><MetricTable headings={['Stage', 'Failed', 'Retried']}>
          {data.stages.map((stage) => <tr key={stage.stage}><td className="capitalize">{stage.stage}</td><td>{stage.failed}</td><td>{stage.retried}</td></tr>)}
        </MetricTable></div>}
        <Link className="mt-3 inline-block text-sm underline" to="/jobs">Open clip jobs</Link>
      </Panel>
    </div>
  </>
}
