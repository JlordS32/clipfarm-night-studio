import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, ContractError, connectionErrorSummary, explainError, isConnectionError } from './api'
import { isBackendOffline, readinessQueryKey } from './backend-status'

// The same failure from a polled query would toast every few seconds; repeat it at most this often.
const repeatAfterMs = 60_000
const errorToastMs = 9_000

declare module '@tanstack/react-query' {
  interface Register {
    // `silentErrors` marks work that explains its own failures (a banner, or a more specific toast).
    queryMeta: { silentErrors?: boolean }
    mutationMeta: { silentErrors?: boolean }
  }
}

const lastShown = new Map<string, number>()
const lastLogged = new Map<string, number>()

function errorText(error: unknown) {
  if (typeof error === 'string') return error
  return error instanceof Error ? error.message : undefined
}

// Vidstack rejects its in-flight play request with this when a moment click replaces the player.
function isPlayerTeardown(error: unknown) {
  return errorText(error) === 'provider destroyed'
}

function logOperationError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return
  if (isPlayerTeardown(error)) {
    const key = 'provider-destroyed'
    const now = Date.now()
    if (now - (lastLogged.get(key) ?? 0) < repeatAfterMs) return
    lastLogged.set(key, now)
    console.debug('[Night Studio] ui.player.closed')
    return
  }
  const { summary, hint, technical } = explainError(error)
  const detail = error instanceof ApiError && error.detail ? error.detail : ''
  // The request and the backend's raw reason stay in the console for debugging; the page shows plain words.
  const request = error instanceof ApiError || error instanceof ContractError ? error.request : undefined
  const reason = [technical, request, detail].filter(Boolean).join(' · ') || (error instanceof Error ? undefined : errorText(error))
  const key = `${summary}|${reason ?? ''}|${detail}`
  const now = Date.now()
  if (now - (lastLogged.get(key) ?? 0) < repeatAfterMs) return
  lastLogged.set(key, now)
  const where = reason ? ` (${reason})` : ''
  // Debug level: the page already told the person in plain words; this keeps the trace for whoever debugs it.
  console.debug(`[Night Studio] ui.request.failed ${summary} ${hint}${where}`)
}

function toastError(error: unknown) {
  const { summary, hint } = explainError(error)
  const now = Date.now()
  if (now - (lastShown.get(summary) ?? 0) < repeatAfterMs) return
  lastShown.set(summary, now)
  toast.error(summary, { id: summary, description: hint, duration: errorToastMs })
}

export function reportUnexpectedError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return
  logOperationError(error)
  if (isPlayerTeardown(error)) return
  toastError(error)
}

export function dismissConnectionError() {
  toast.dismiss(connectionErrorSummary)
  lastShown.delete(connectionErrorSummary)
}

// The connection banner and local read states cover transport failures. Commands still report their outcome.
export function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
    queryCache: new QueryCache({
      onError: (error, query) => {
        const covered = isConnectionError(error) && isBackendOffline(client.getQueryState(readinessQueryKey)?.error)
        logOperationError(error)
        if (!covered && !query.meta?.silentErrors && !(error instanceof DOMException && error.name === 'AbortError')) toastError(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        logOperationError(error)
        if (!mutation.meta?.silentErrors) toastError(error)
      },
    }),
  })
  return client
}
