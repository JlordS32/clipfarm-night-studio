import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { apiErrorMessage } from '../../shared/api'
import { artifactUrl, clipQuery } from './api'

export function ClipPlayback() {
  const { runId } = useParams()
  if (!runId) return <p role="alert">Choose a clip from the library.</p>
  return <ClipInspector runId={runId} />
}

function ClipInspector({ runId }: { runId: string }) {
  const query = useQuery(clipQuery(runId))
  const current = query.data?.revisions.find((revision) => revision.id === query.data.current_revision_id)

  return (
    <section aria-labelledby="clip-heading">
      <Link className="text-sm font-semibold text-violet" to="/clips">Back to clips</Link>
      <h1 id="clip-heading" className="my-4 text-3xl font-semibold tracking-tight">Clip playback</h1>
      {query.isPending && <p role="status" className="text-muted">Loading revision…</p>}
      {query.isError && <div role="alert">
        <p>{apiErrorMessage(query.error)}</p>
        <button className="mt-3 font-semibold text-violet" type="button" onClick={() => void query.refetch()}>Try again</button>
      </div>}
      {query.isSuccess && !current && <p className="text-muted">There is no current revision to play.</p>}
      {current && (
        <div className="grid overflow-hidden rounded-xl border border-line bg-panel md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ClipVideo key={current.artifact_id} id={current.artifact_id} />
          <div className="p-6">
            <h2 className="text-xl font-semibold">Revision {current.revision}</h2>
            <p className="mt-2 text-muted">{query.data?.approved_revision_id === current.id ? 'Approved' : 'Current render'}</p>
            <p className="mt-4 wrap-anywhere font-mono text-xs text-muted">Run {runId}</p>
          </div>
        </div>
      )}
    </section>
  )
}

function ClipVideo({ id }: { id: string }) {
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  return (
    <figure className="grid min-h-64 place-content-center bg-ground p-4">
      <video key={attempt} className="max-h-[65dvh] max-w-full" aria-label="Current clip render" src={artifactUrl(id)} controls playsInline preload="metadata" onError={() => setFailed(true)} />
      {failed && <figcaption className="mt-3 text-center text-sm" role="alert">
        <p>The render could not be played. It may no longer be in storage.</p>
        <button className="mt-2 font-semibold text-violet" type="button" onClick={() => {
          setFailed(false)
          setAttempt((value) => value + 1)
        }}>Retry playback</button>
      </figcaption>}
    </figure>
  )
}
