import { useEffect, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ReadError } from '../../shared/feedback'
import { clipPages, type Clip } from './api'
import { isTyping } from '../../shared/keyboard'
import { ClipReview } from './clip-playback'
import { clipLink, clipTitle, reviewGroup } from './presentation'
import { Button } from '@/components/ui/button'

const nextKeys = new Set(['j', 'ArrowRight'])
const previousKeys = new Set(['k', 'ArrowLeft'])

// Works through clips that need review one at a time. Decided or skipped clips go into this session's history,
// so Back can revisit them even after a decision takes them out of the queue.
export function ReviewPage() {
  const query = useInfiniteQuery(clipPages)
  const [history, setHistory] = useState<string[]>([])
  const [revisiting, setRevisiting] = useState<string>()
  const clips: Clip[] = [...new Map(query.data?.pages.flat().map(clip => [clip.run_id, clip])).values()]
  const waiting = clips.filter(clip => reviewGroup(clip) === 'ready' && !history.includes(clip.run_id))
  const currentId = revisiting ?? waiting[0]?.run_id
  const current = clips.find(clip => clip.run_id === currentId)
  const position = revisiting ? history.indexOf(revisiting) : -1

  function next() {
    if (revisiting) {
      setRevisiting(history[position + 1])
      return
    }
    if (currentId) setHistory(previous => [...previous, currentId])
  }
  function back() {
    const index = revisiting ? position - 1 : history.length - 1
    if (index >= 0) setRevisiting(history[index])
  }

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return
      if (nextKeys.has(event.key) && currentId) {
        event.preventDefault()
        next()
      } else if (previousKeys.has(event.key)) {
        event.preventDefault()
        back()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  const reviewed = history.length
  const canGoBack = revisiting ? position > 0 : history.length > 0
  return (
    <section className="grid gap-5" aria-labelledby="review-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="review-heading" className="text-3xl font-medium">Review</h1>
          <p className="mt-1 text-muted-foreground">
            {query.isPending ? 'Loading the review queue…' : `${waiting.length} clip${waiting.length === 1 ? '' : 's'} waiting${reviewed ? ` · ${reviewed} done this session` : ''}`}
          </p>
        </div>
        <div className="flex items-center gap-2" aria-label="Queue navigation">
          <Button variant="outline" type="button" disabled={!canGoBack} onClick={back} aria-keyshortcuts="K">
            ← Back<kbd className="ml-1 rounded border border-current/30 px-1 text-xs opacity-70">K</kbd>
          </Button>
          <Button variant="outline" type="button" disabled={!currentId} onClick={next} aria-keyshortcuts="J">
            Skip →<kbd className="ml-1 rounded border border-current/30 px-1 text-xs opacity-70">J</kbd>
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Keys: <b className="font-medium text-ink">A</b> approve, <b className="font-medium text-ink">R</b> reject, <b className="font-medium text-ink">C</b> request changes, <b className="font-medium text-ink">J</b> skip, <b className="font-medium text-ink">K</b> back. A decision moves to the next clip.</p>
      {query.isError && <ReadError error={query.error} retry={() => void query.refetch()} />}
      {query.isSuccess && !current && <div className="rounded-lg border border-dashed border-line p-6">
        <p className="font-medium">Nothing left to review.</p>
        <p className="mt-1 text-sm text-muted-foreground">New clips appear here once they are rendered and assessed. {reviewed > 0 && `You worked through ${reviewed} this session.`}</p>
        <Button asChild variant="outline" className="mt-4"><Link to="/clips">Open the clip library</Link></Button>
      </div>}
      {current && <>
        <p className="text-sm">
          {revisiting ? 'Revisiting' : 'Now reviewing'} <Link className="font-medium hover:underline" to={clipLink(current)}>{clipTitle(current)}</Link>
        </p>
        <ClipReview key={current.run_id} runId={current.run_id} shortcuts onDecided={next} />
      </>}
    </section>
  )
}
