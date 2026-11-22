import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ToastContext, type ToastInput, type ToastTone } from './use-toast'

type Toast = ToastInput & { id: number; tone: ToastTone }

const visibleLimit = 4
const lifetimeMs: Record<ToastTone, number> = { success: 4000, info: 6000, error: 9000 }

function ToastItem({ toast, dismiss }: { toast: Toast; dismiss: (id: number) => void }) {
  // Hovering or focusing a toast pauses its timer so it can be read or followed.
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused) return
    const timer = window.setTimeout(() => dismiss(toast.id), lifetimeMs[toast.tone])
    return () => window.clearTimeout(timer)
  }, [paused, toast.id, toast.tone, dismiss])
  return (
    <li className="toast" data-tone={toast.tone} role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <i className="status-dot" aria-hidden="true" data-tone={toast.tone === 'success' ? 'live' : toast.tone === 'info' ? 'active' : 'alert'} />
      <p>{toast.text}</p>
      {toast.to && <Link to={toast.to} onClick={() => dismiss(toast.id)}>{toast.linkText ?? 'Open'}</Link>}
      <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(toast.id)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
      </button>
    </li>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(0)
  const dismiss = useCallback((id: number) => setToasts(current => current.filter(toast => toast.id !== id)), [])
  const notify = useCallback((input: ToastInput) => {
    nextId.current += 1
    const toast = { ...input, tone: input.tone ?? 'success', id: nextId.current }
    setToasts(current => [...current, toast].slice(-visibleLimit))
  }, [])
  const value = useMemo(() => notify, [notify])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ol className="toasts" aria-label="Notifications">
        {toasts.map(toast => <ToastItem key={toast.id} toast={toast} dismiss={dismiss} />)}
      </ol>
    </ToastContext.Provider>
  )
}
