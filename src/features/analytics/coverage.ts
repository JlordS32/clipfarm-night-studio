// How the planned recording time split: analyzed, lost to each recorded gap reason, and not scanned yet.
export type CoveragePart = { key: string; label: string; ms: number; tone: string }

// Gap reasons beyond this many fold into one part, so every colour stays distinguishable.
const namedGapReasons = 3

export function coverageParts(coveredMs: number, plannedMs: number, gaps: { reason: string; duration_ms: number }[]): CoveragePart[] {
  const ranked = gaps.filter((gap) => gap.duration_ms > 0).toSorted((a, b) => b.duration_ms - a.duration_ms)
  const named = ranked.slice(0, namedGapReasons).map((gap, index) => ({
    key: `gap-${gap.reason}`, label: sentenceCase(gap.reason), ms: gap.duration_ms, tone: `gap-${index + 1}`,
  }))
  const otherMs = ranked.slice(namedGapReasons).reduce((total, gap) => total + gap.duration_ms, 0)
  const gapMs = ranked.reduce((total, gap) => total + gap.duration_ms, 0)
  const parts: CoveragePart[] = [
    { key: 'analyzed', label: 'Analyzed', ms: plannedMs > 0 ? Math.min(coveredMs, plannedMs) : coveredMs, tone: 'analyzed' },
    ...named,
    ...(otherMs > 0 ? [{ key: 'gap-other', label: 'Other gaps', ms: otherMs, tone: 'gap-other' }] : []),
    { key: 'unscanned', label: 'Not scanned yet', ms: Math.max(0, plannedMs - coveredMs - gapMs), tone: 'unscanned' },
  ]
  return parts.filter((part) => part.ms > 0)
}

function sentenceCase(code: string) {
  const text = code.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
