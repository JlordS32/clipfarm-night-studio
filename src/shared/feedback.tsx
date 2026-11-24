import { useState } from 'react'
import { AlertCircle, ChevronDown, RotateCw } from 'lucide-react'
import { explainError } from './api'
import { Button } from '@/components/ui/button'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function TechnicalLine({ technical }: { technical?: string }) {
  const [open, setOpen] = useState(false)
  if (!technical) return null
  return <span className="text-xs text-muted-foreground">
    <button type="button" className="inline-flex cursor-pointer items-center gap-0.5 hover:text-ink" aria-expanded={open} onClick={() => setOpen(!open)}>
      Details<ChevronDown className={`size-3 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
    </button>
    {open && <code className="ml-2 font-mono">{technical}</code>}
  </span>
}

// A failed read, shown inside the block that failed: what failed, what to do, and Retry. When a refresh fails over
// data already on screen, a one-line notice keeps that data visible and says how old it is.
export function ReadError({ error, retry, what = 'this', updatedAt, retrying = false }: {
  error: unknown; retry: () => void; what?: string; updatedAt?: number; retrying?: boolean
}) {
  const { summary, hint, technical } = explainError(error)
  const retryButton = <Button size="sm" variant="outline" type="button" disabled={retrying} onClick={retry}>
    <RotateCw className={retrying ? 'animate-spin' : undefined} aria-hidden="true" />{retrying ? 'Retrying…' : 'Retry'}
  </Button>
  if (updatedAt) return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <AlertCircle className="size-4 text-destructive" aria-hidden="true" />
      <span>Couldn't refresh {what}. Showing data from {timeFormat.format(updatedAt)}. {summary}</span>
      <button type="button" className="text-ink underline-offset-4 hover:underline" onClick={retry} disabled={retrying}>Retry</button>
    </div>
  )
  return (
    <div role="alert" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-lg border border-line bg-panel p-4">
      <AlertCircle className="mt-0.5 size-4 text-destructive" aria-hidden="true" />
      <div className="grid gap-1">
        <p className="font-medium">Couldn't load {what}.</p>
        <p className="text-sm text-muted-foreground">{summary} {hint}</p>
        <TechnicalLine technical={technical} />
      </div>
      <div className="col-start-2">{retryButton}</div>
    </div>
  )
}

// A refused or failed command beside the control that sent it; red only on the icon so the reason stays readable.
export function CommandError({ error }: { error: unknown }) {
  if (!error) return null
  const { summary, hint, technical } = explainError(error)
  return (
    <div role="alert" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-sm">
      <AlertCircle className="mt-0.5 size-4 text-destructive" aria-hidden="true" />
      <p><span className="font-medium">{summary}</span> <span className="text-muted-foreground">{hint}</span></p>
      <span className="col-start-2"><TechnicalLine technical={technical} /></span>
    </div>
  )
}

// A local validation message, styled like a command error so every form speaks the same way.
export function FieldError({ message }: { message: string }) {
  if (!message) return null
  return (
    <p role="alert" className="flex items-start gap-2 text-sm">
      <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />{message}
    </p>
  )
}

type QueryState = { isError: boolean; error: unknown; data: unknown; dataUpdatedAt: number; isFetching: boolean; refetch: () => unknown }

export function ReadNotice({ query, what }: { query: QueryState; what: string }) {
  if (!query.isError) return null
  return <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
    <AlertCircle className="size-3.5 text-destructive" aria-hidden="true" />
    <span>Couldn't {query.data !== undefined ? 'refresh' : 'load'} {what}.</span>
    <button type="button" className="text-ink underline-offset-4 hover:underline"
      disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? 'Retrying…' : 'Retry'}</button>
  </div>
}

// The standard error slot for a query: nothing while it is fine, a stale notice over kept data, or the full block.
export function QueryError({ query, what }: { query: QueryState; what: string }) {
  if (!query.isError) return null
  return <ReadError error={query.error} what={what} retrying={query.isFetching} retry={() => void query.refetch()}
    updatedAt={query.data !== undefined && query.dataUpdatedAt ? query.dataUpdatedAt : undefined} />
}
