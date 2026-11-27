import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useToast, type ToastTone } from '../../shared/use-toast'
import { activityQuery, type ActivityEvent } from './api'
import { describe } from './describe'

// Background outcomes the owner did not just trigger themselves. Their own actions (a scan started, picks queued,
// a review, a settings save) already toast where they happen, so those kinds are left out here to avoid doubles.
function toneFor(event: ActivityEvent): ToastTone | undefined {
  const state = typeof event.data.state === 'string' ? event.data.state : ''
  switch (event.kind) {
    case 'scan_finished': return state === 'failed' ? 'error' : state === 'cancelled' ? undefined : 'success'
    case 'completed': return event.data.stage === 'assess' ? 'success' : undefined
    case 'failed': return 'error'
    case 'account_state': return state === 'ready' ? 'info' : 'error'
    case 'publication_published': return 'success'
    case 'publication_failed': case 'publication_unconfirmed': case 'channel_reconnect_required': return 'error'
    case 'publishing_quota_reached': return 'info'
    default: return undefined
  }
}

// Toasts each new notable event once. Events present on first load are history and stay silent.
export function EventToasts() {
  const notify = useToast()
  const { data } = useQuery(activityQuery)
  const newestSeen = useRef<number>(undefined)

  useEffect(() => {
    if (!data) return
    const newest = data.reduce((max, event) => Math.max(max, event.id), 0)
    if (newestSeen.current === undefined) {
      newestSeen.current = newest
      return
    }
    const fresh = data.filter(event => event.id > (newestSeen.current ?? newest)).sort((a, b) => a.id - b.id)
    newestSeen.current = Math.max(newestSeen.current, newest)
    for (const event of fresh) {
      const tone = toneFor(event)
      if (!tone) continue
      const entry = describe(event)
      const linkText = event.kind === 'completed' ? 'Review clip' : 'Open'
      notify({ text: event.kind === 'completed' ? 'Clip ready for review' : entry.text, tone, to: entry.to, linkText })
    }
  }, [data, notify])

  return null
}
