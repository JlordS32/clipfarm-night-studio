import { useQuery } from '@tanstack/react-query'
import { byteLabel, storageQuery } from './api'
import { Progress } from '@/components/ui/progress'

const nearlyFull = 0.9

// Artifact store use against its limit; amber when nearly full so the owner deletes before renders fail.
export function StorageMeter() {
  const { data, isPending, isError } = useQuery(storageQuery)
  if (isPending) return <p role="status" className="text-sm text-muted-foreground">Checking storage…</p>
  if (isError || !data) return <p className="text-sm text-muted-foreground">Storage use is unavailable.</p>
  const share = data.limit_bytes > 0 ? data.used_bytes / data.limit_bytes : 0
  return (
    <div className="grid gap-2" aria-label="Clip storage">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span><b className="font-medium tabular-nums">{byteLabel(data.used_bytes)}</b> of {byteLabel(data.limit_bytes)} used</span>
        <span className={share >= nearlyFull ? 'text-status-wait' : 'text-muted-foreground'}>{byteLabel(data.available_bytes)} free</span>
      </div>
      <Progress aria-label="Clip storage used" value={Math.min(100, share * 100)} className={share >= nearlyFull ? '[&>*]:bg-status-wait' : undefined} />
      <p className="text-xs text-muted-foreground">Rendered clips and their sources. Excludes the database, raw capture and model caches.</p>
    </div>
  )
}
