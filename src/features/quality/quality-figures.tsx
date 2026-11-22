import { useQuery } from '@tanstack/react-query'
import { qualityQuery } from './api'

const unavailable = 'Not yet'
const percent = (rate: number | null) => rate === null ? unavailable : `${Math.round(rate * 100)}%`

// Three figures for recording scans, each with the counts behind it; a null rate has no denominator yet.
export function QualityFigures() {
  const { data, isPending, isError } = useQuery(qualityQuery)
  if (isPending || isError || !data) return null
  const figures = [
    { label: 'Pick rate', value: percent(data.pick_rate), detail: `${data.picked_candidates} of ${data.candidates} moments picked` },
    { label: 'Approval rate', value: percent(data.approval_rate), detail: `${data.approved_clips} of ${data.reviewed_clips} reviewed clips approved` },
    { label: 'Clips per recording', value: data.clips_per_recording === null ? unavailable : data.clips_per_recording.toFixed(1), detail: `${data.clips} clips from ${data.recordings} recordings` },
  ]
  return (
    <section aria-labelledby="quality-heading" className="grid gap-3">
      <h2 id="quality-heading" className="font-medium">How it is going</h2>
      <dl className="grid gap-4 rounded-lg border border-line bg-panel p-5 sm:grid-cols-3">
        {figures.map(figure => <div key={figure.label} className="grid gap-1">
          <dt className="text-xs text-muted-foreground">{figure.label}</dt>
          <dd className="text-2xl font-medium tabular-nums">{figure.value}</dd>
          <dd className="text-xs text-muted-foreground">{figure.detail}</dd>
        </div>)}
      </dl>
    </section>
  )
}
