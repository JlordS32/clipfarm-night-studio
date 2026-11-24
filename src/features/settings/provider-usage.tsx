import { useState } from 'react'
import { Loading, Skeleton } from '../../shared/skeleton'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { QueryError } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { providerUsageQuery, type EditorialProvider, type UsageWindow } from './editorial-api'

const minutesPerHour = 60
const minutesPerDay = 24 * minutesPerHour

function windowLabel(window: UsageWindow) {
  if (window.label) return window.label
  const minutes = window.window_minutes
  if (minutes === null) return window.window === 'primary' ? 'Primary limit' : 'Secondary limit'
  if (minutes % minutesPerDay === 0) return `${minutes / minutesPerDay}-day limit`
  if (minutes % minutesPerHour === 0) return `${minutes / minutesPerHour}-hour limit`
  return `${minutes}-minute limit`
}

export function ProviderUsage({ provider, name, mode }: {
  provider: EditorialProvider['provider']; name: string; mode: EditorialProvider['credential_mode']
}) {
  const [open, setOpen] = useState(false)
  const query = useQuery({ ...providerUsageQuery(provider, mode), enabled: open })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button type="button" variant="ghost" size="sm">Usage</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{name} usage</DialogTitle>
          <DialogDescription>{mode === 'dedicated' ? 'Separate ClipFarm account' : 'Shared terminal account'}</DialogDescription>
        </DialogHeader>
        {query.isPending && <Loading label="Reading subscription limits…">
          <div className="grid gap-4">{[0, 1].map(index => <div key={index} className="grid gap-2">
            <Skeleton className="h-4 w-1/3" /><Skeleton className="h-2 w-full rounded-full" /><Skeleton className="h-3 w-1/2" />
          </div>)}</div>
        </Loading>}
        <QueryError query={query} what={`${name} usage`} />
        {query.data && (!query.data.windows?.length ? <p className="text-sm text-muted-foreground">{name} did not report usage limits for this login.</p>
          : <ul className="grid gap-4">{query.data.windows.map(window => {
            const label = windowLabel(window)
            return <li key={window.window} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span>{label}</span><span className="tabular-nums">{Math.round(window.used_percent)}% used</span>
              </div>
              <Progress aria-label={label} value={window.used_percent} />
              {window.resets_at && <p className="text-xs text-muted-foreground">Resets {dateLabel(window.resets_at)}</p>}
            </li>
          })}</ul>)}
      </DialogContent>
    </Dialog>
  )
}
