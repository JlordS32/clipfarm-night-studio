import { useContext, type ReactNode } from 'react'
import { AlertCircle, WifiOff } from 'lucide-react'
import { explainError, isConnectionError } from './api'
import { BackendUnavailableContext } from './backend-status'
import { Button } from '@/components/ui/button'
import './feedback.css'

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function TechnicalLine({ technical }: { technical?: string }) {
  if (!technical) return null
  return <details className="feedback-details">
    <summary>Details</summary>
    <code>{technical}</code>
  </details>
}

function Retry({ retry, retrying }: { retry: () => void; retrying?: boolean }) {
  return <Button className="feedback-retry" variant="ghost" size="sm" type="button" disabled={retrying} onClick={retry}>
    {retrying ? 'Retrying…' : 'Retry'}
  </Button>
}

export function WorkspaceNotice({ label, title, children, action, tone = 'warning' }: {
  label?: string; title: string; children?: ReactNode; action?: ReactNode; tone?: 'offline' | 'warning' | 'quiet'
}) {
  const Icon = tone === 'offline' ? WifiOff : AlertCircle
  return <div className="workspace-notice" data-tone={tone} role={tone === 'quiet' ? 'status' : 'alert'} aria-label={label}>
    <Icon aria-hidden="true" />
    <p><strong>{title}</strong>{children && <span>{children}</span>}</p>
    {action}
  </div>
}

export function ReadError({ error, retry, what = 'this', updatedAt, retrying = false }: {
  error: unknown; retry: () => void; what?: string; updatedAt?: number; retrying?: boolean
}) {
  const unavailable = useContext(BackendUnavailableContext) && isConnectionError(error)
  if (unavailable && updatedAt) return null
  const { summary, hint, technical } = explainError(error)
  if (updatedAt) return (
    <div role="status" className="feedback-inline">
      <p>Couldn't refresh {what}. <span>Last updated {timeFormat.format(updatedAt)}.</span></p>
      <Retry retry={retry} retrying={retrying} />
    </div>
  )
  return (
    <div role="alert" className="feedback-panel">
      <AlertCircle aria-hidden="true" />
      <div>
        <p className="font-medium">Couldn't load {what}.</p>
        <p className="text-muted-foreground">{unavailable ? 'Waiting for the backend to reconnect.' : `${summary} ${hint}`}</p>
        {!unavailable && <TechnicalLine technical={technical} />}
      </div>
      <Retry retry={retry} retrying={retrying} />
    </div>
  )
}

// A refused or failed command beside the control that sent it; red only on the icon so the reason stays readable.
export function CommandError({ error }: { error: unknown }) {
  if (!error) return null
  const { summary, hint, technical } = explainError(error)
  return (
    <div role="alert" className="feedback-command">
      <AlertCircle aria-hidden="true" />
      <div>
        <p><strong>{summary}</strong> <span className="text-muted-foreground">{hint}</span></p>
        <TechnicalLine technical={technical} />
      </div>
    </div>
  )
}

// A local validation message, styled like a command error so every form speaks the same way.
export function FieldError({ message }: { message: string }) {
  if (!message) return null
  return (
    <p role="alert" className="feedback-command">
      <AlertCircle aria-hidden="true" />{message}
    </p>
  )
}

type QueryState = { isError: boolean; error: unknown; data: unknown; dataUpdatedAt: number; isFetching: boolean; refetch: () => unknown }

export function ReadNotice({ query, what }: { query: QueryState; what: string }) {
  const unavailable = useContext(BackendUnavailableContext)
  if (!query.isError || (unavailable && isConnectionError(query.error))) return null
  return <div role="status" className="feedback-inline feedback-inline-compact">
    <p>Couldn't {query.data !== undefined ? 'refresh' : 'load'} {what}.</p>
    <Retry retry={() => void query.refetch()} retrying={query.isFetching} />
  </div>
}

// The standard error slot for a query: nothing while it is fine, a stale notice over kept data, or the full block.
export function QueryError({ query, what }: { query: QueryState; what: string }) {
  if (!query.isError) return null
  return <ReadError error={query.error} what={what} retrying={query.isFetching} retry={() => void query.refetch()}
    updatedAt={query.data !== undefined && query.dataUpdatedAt ? query.dataUpdatedAt : undefined} />
}
