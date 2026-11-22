import { apiErrorMessage } from './api'

export function ReadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="rounded-lg border border-line bg-panel p-4" role="alert">
      <p>{apiErrorMessage(error)}</p>
      <button className="mt-2 text-ink" type="button" onClick={retry}>Try again</button>
    </div>
  )
}

export function CommandError({ error }: { error: unknown }) {
  return error ? <p className="text-sm text-destructive" role="alert">{apiErrorMessage(error)}</p> : null
}
