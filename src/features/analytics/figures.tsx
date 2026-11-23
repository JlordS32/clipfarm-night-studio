import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Counts, Overview } from './api'

const hourMs = 3_600_000
const minuteMs = 60_000
const secondMs = 1000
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
  return <section className="min-w-0 rounded-md border bg-card p-4">
    <h2 className="mb-3 text-lg font-medium">{title}</h2>
    {children}
  </section>
}

function MetricTable({ headings, children }: { headings: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={headings[0] + ' metrics'}>
    <table className="w-full whitespace-nowrap text-left text-sm">
      <thead className="text-muted-foreground"><tr>{headings.map((name) =>
        <th key={name} scope="col" className="px-2 py-2 font-medium">{name}</th>)}</tr></thead>
      <tbody className="[&_td]:px-2 [&_td]:py-2 [&_tr]:border-b">{children}</tbody>
    </table>
  </div>
}

function trendDate(day: string) {
  return shortDate.format(new Date(day))
}

function Trend({ daily }: { daily: Overview['daily'] }) {
  const [metric, setMetric] = useState<'recordings' | 'picked' | 'rendered' | 'approved'>('rendered')
  const peak = Math.max(1, ...daily.map((day) => day[metric]))
  const last = daily.at(-1)
  return <Panel title="Daily scan cohorts">
    <label className="flex flex-wrap items-center gap-2 text-sm">Chart metric
      <select className="rounded border bg-background px-2 py-1" value={metric} onChange={(event) => {
        const value = event.target.value
        if (value === 'recordings' || value === 'picked' || value === 'rendered' || value === 'approved') setMetric(value)
      }}>
        <option value="recordings">Recordings</option><option value="picked">Picks</option>
        <option value="rendered">Rendered clips</option><option value="approved">Current approvals</option>
      </select>
    </label>
    <div className="mt-4 flex h-32 items-end gap-px border-b" aria-hidden="true">
      {daily.map((day) => <div key={day.date} className="min-w-0 flex-1 bg-primary/75"
        style={{ height: `${day[metric] / peak * 100}%` }} title={`${day.date} · ${day[metric]}`} />)}
    </div>
    <div className="mt-1 flex justify-between text-xs text-muted-foreground">
      <span>{daily[0] && trendDate(daily[0].date)}</span>
      <span>{last && trendDate(last.date)}</span>
    </div>
    <details className="mt-3 text-sm">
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

function Streamers({ streamers }: { streamers: Overview['streamers'] }) {
  const [sort, setSort] = useState('yield')
  const rows = [...streamers].sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name)
    if (sort === 'approved') return b.approved - a.approved
    if (sort === 'coverage') return b.covered_ms - a.covered_ms
    return (streamerYield(b) ?? -1) - (streamerYield(a) ?? -1)
  })
  return <Panel title="Streamer performance">
    {rows.length ? <>
      <label className="mb-2 flex items-center gap-2 text-sm">Sort by
        <select value={sort} onChange={(event) => setSort(event.target.value)} className="rounded border bg-background px-2 py-1">
          <option value="yield">Approvals per covered hour</option><option value="approved">Approvals</option>
          <option value="coverage">Covered hours</option><option value="name">Name</option>
        </select>
      </label>
      <MetricTable headings={['Streamer', 'Covered hours', 'Candidates / h', 'Pick rate', 'Rendered', 'Approved', 'Approvals / h']}>
        {rows.map((row) => {
          const yieldPerHour = streamerYield(row)
          return <tr key={row.profile_id ?? ''}>
            <td>{row.profile_id ? <Link className="underline" to={`/streamers/${encodeURIComponent(row.profile_id)}`}>{row.name}</Link> : row.name}</td>
            <td>{decimal.format(row.covered_ms / hourMs)}</td>
            <td>{row.covered_ms ? decimal.format(row.candidates * hourMs / row.covered_ms) : '—'}</td>
            <td>{rate(row.picked, row.candidates)} ({row.picked}/{row.candidates})</td>
            <td>{integer.format(row.rendered)}</td><td>{integer.format(row.approved)}</td>
            <td>{yieldPerHour === null ? '—' : decimal.format(yieldPerHour)}</td>
          </tr>
        })}
      </MetricTable>
    </> : <p className="text-sm text-muted-foreground">No streamer data for these filters.</p>}
  </Panel>
}

export function DashboardFigures({ data }: { data: Overview }) {
  const { current, previous } = data
  const peak = Math.max(1, ...funnel.map(([metric]) => current[metric]))
  return <>
    {!current.scans && <p role="status" className="rounded border p-4">No recording scans match this date range and filters.</p>}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map(([key, label]) => {
        const format = key === 'covered_ms'
          ? (value: number) => decimal.format(value / hourMs)
          : (value: number) => integer.format(value)
        const delta = current[key] - previous[key]
        return <div key={key} className="rounded-md border bg-card p-4">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold">{format(current[key])}</p>
          <p className="text-xs text-muted-foreground">{delta > 0 ? '+' : ''}{format(delta)} vs prior period</p>
        </div>
      })}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Scan-to-approval funnel">
        <p className="mb-3 text-sm text-muted-foreground">Scans are grouped by creation date. Later picks and reviews follow their scan. Clip counts use distinct runs. Recent scans may still be in progress.</p>
        <div className="grid gap-2">{funnel.map(([key, label]) => <div key={key}>
          <div className="flex justify-between text-sm"><span>{label}</span><strong>{integer.format(current[key])}</strong></div>
          <div className="h-1.5 rounded bg-muted" aria-hidden="true"><div className="h-full rounded bg-primary/75"
            style={{ width: `${current[key] / peak * 100}%` }} /></div>
        </div>)}</div>
        <p className="mt-3 text-sm">Pick rate {rate(current.picked, current.candidates)} · Approval rate {rate(current.approved, current.reviewed)}</p>
      </Panel>
      <Trend daily={data.daily} />
    </div>
    <Streamers streamers={data.streamers} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Scan coverage">
        <p className="text-sm">{duration(current.covered_ms)} analyzed of {duration(current.planned_ms)} planned ({rate(current.covered_ms, current.planned_ms)})</p>
        <ul className="my-3 grid gap-1 text-sm">
          {Object.entries(data.scan_states).map(([state, count]) =>
            <li key={state} className="flex justify-between"><span className="capitalize">{state.replaceAll('_', ' ')}</span>{integer.format(count)}</li>)}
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
