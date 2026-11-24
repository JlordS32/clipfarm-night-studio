import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { connectionErrorSummary, explainError, isConnectionError } from './api'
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

function toastError(error: unknown) {
  const { summary, hint } = explainError(error)
  const now = Date.now()
  if (now - (lastShown.get(summary) ?? 0) < repeatAfterMs) return
  lastShown.set(summary, now)
  toast.error(summary, { id: summary, description: hint, duration: errorToastMs })
}

export function reportUnexpectedError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return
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
        if (!covered && !query.meta?.silentErrors && !(error instanceof DOMException && error.name === 'AbortError')) toastError(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.silentErrors) toastError(error)
      },
    }),
  })
  return client
}
