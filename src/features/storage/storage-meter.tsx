import { useQuery } from '@tanstack/react-query'
import { Loading, Skeleton } from '../../shared/skeleton'
import { QueryError } from '../../shared/feedback'
import { byteLabel, storageQuery } from './api'
import { Progress } from '@/components/ui/progress'

const nearlyFull = 0.9

// Artifact store use against its limit; amber when nearly full so the owner deletes before renders fail.
export function StorageMeter() {
  const query = useQuery(storageQuery)
  const { data, isPending } = query
  if (isPending) return <Loading label="Checking storage…">
    <div className="grid gap-2">
      <div className="flex justify-between gap-4"><Skeleton className="h-5 w-40" /><Skeleton className="h-5 w-16" /></div>
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  </Loading>
  if (!data) return <QueryError query={query} what="storage use" />
  const share = data.limit_bytes > 0 ? data.used_bytes / data.limit_bytes : 0
  return (
    <div className="grid gap-2" aria-label="Clip storage">
      <QueryError query={query} what="storage use" />
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span><b className="font-medium tabular-nums">{byteLabel(data.used_bytes)}</b> of {byteLabel(data.limit_bytes)} used</span>
        <span className={share >= nearlyFull ? 'text-status-wait' : 'text-muted-foreground'}>{byteLabel(data.available_bytes)} free</span>
      </div>
      <Progress aria-label="Clip storage used" value={Math.min(100, share * 100)} className={share >= nearlyFull ? '[&>*]:bg-status-wait' : undefined} />
      <p className="text-xs text-muted-foreground">Rendered clips and their sources. Excludes the database, raw capture and model caches.</p>
    </div>
  )
}
