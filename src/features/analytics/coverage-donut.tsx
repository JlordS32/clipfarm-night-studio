import { useState } from 'react'
import type { CoveragePart } from './coverage'

const radius = 52
const thickness = 16
const circumference = 2 * Math.PI * radius
// Surface showing between neighbouring parts, in the same units as the circle's length.
const gapLength = 2

// The planned time as a donut: one arc per part, the analyzed share (or the part in focus) in the middle.
export function CoverageDonut({ parts, plannedMs, duration, share }: {
  parts: CoveragePart[]; plannedMs: number; duration: (ms: number) => string; share: (part: number, whole: number) => string
}) {
  const [focused, setFocused] = useState<string>()
  const total = parts.reduce((sum, part) => sum + part.ms, 0) || 1
  const active = parts.find((part) => part.key === focused)
  const analyzed = parts.find((part) => part.key === 'analyzed')
  const starts = parts.map((_, index) => parts.slice(0, index).reduce((sum, part) => sum + (part.ms / total) * circumference, 0))
  return (
    <div className="coverage-donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={`Scan coverage: ${parts.map((part) => `${part.label} ${share(part.ms, total)}`).join(', ')}`}>
        <circle cx="70" cy="70" r={radius} fill="none" strokeWidth={thickness} className="coverage-track" />
        {parts.map((part, index) => {
          const length = (part.ms / total) * circumference
          const drawn = parts.length > 1 ? Math.max(0, length - gapLength) : length
          return <circle key={part.key} cx="70" cy="70" r={radius} fill="none" strokeWidth={thickness}
            data-tone={part.tone} className="coverage-arc" tabIndex={0} aria-label={`${part.label}: ${duration(part.ms)}`}
            strokeDasharray={`${drawn} ${circumference - drawn}`} strokeDashoffset={-starts[index]}
            transform="rotate(-90 70 70)" data-active={focused === part.key || undefined}
            onMouseEnter={() => setFocused(part.key)} onMouseLeave={() => setFocused(undefined)}
            onFocus={() => setFocused(part.key)} onBlur={() => setFocused(undefined)} />
        })}
        <text x="70" y="68" textAnchor="middle" className="coverage-figure">{active ? share(active.ms, total) : share(analyzed?.ms ?? 0, plannedMs)}</text>
        <text x="70" y="86" textAnchor="middle" className="coverage-caption">{active ? active.label : 'analyzed'}</text>
      </svg>
      <ul className="coverage-legend" aria-label="Scan coverage parts">
        {parts.map((part) => <li key={part.key} data-active={focused === part.key || undefined}
          onMouseEnter={() => setFocused(part.key)} onMouseLeave={() => setFocused(undefined)}>
          <span className="coverage-swatch" data-tone={part.tone} aria-hidden="true" />
          <span className="truncate">{part.label}</span>
          <span className="tabular-nums text-muted-foreground">{duration(part.ms)}</span>
          <span className="tabular-nums">{share(part.ms, total)}</span>
        </li>)}
      </ul>
    </div>
  )
}
