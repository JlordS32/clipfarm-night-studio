import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { explainError } from './api'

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

// Every failed read or command also raises a toast, on top of the in-block error, so failures are noticed from any
// page. Aborted requests are not failures.
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (!query.meta?.silentErrors && !(error instanceof DOMException && error.name === 'AbortError')) toastError(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.silentErrors) toastError(error)
      },
    }),
  })
}
