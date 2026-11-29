// How much of a limit is used: a bar at the true ratio with both ends in words, amber once nearly spent.
const nearlySpent = 0.9

export function UsageMeter({ label, used, cap, unit, note }: { label: string; used: number; cap: number; unit: string; note?: string }) {
  const share = cap > 0 ? Math.min(1, used / cap) : 0
  const full = used >= cap
  return <div className="usage-meter" data-tone={full || share >= nearlySpent ? 'wait' : undefined}>
    <div className="usage-meter-head">
      <span>{label}</span>
      <span className="tabular-nums"><b>{used}</b> of {cap} {unit}</span>
    </div>
    <div className="usage-meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={Math.min(used, cap)}>
      <span style={{ width: `${share * 100}%` }} />
    </div>
    {note && <p className="usage-meter-note">{note}</p>}
  </div>
}
