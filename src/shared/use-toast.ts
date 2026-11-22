import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

export type ToastTone = 'success' | 'info' | 'error'
export type ToastInput = { text: string; tone?: ToastTone; to?: string; linkText?: string }

// Errors stay longest because they usually need acting on.
const lifetimeMs: Record<ToastTone, number> = { success: 4000, info: 6000, error: 9000 }

// The app's one way to notify: a Sonner toast with an optional in-app link.
export function useToast() {
  const navigate = useNavigate()
  return useCallback(({ text, tone = 'success', to, linkText }: ToastInput) => {
    const action = to ? { label: linkText ?? 'Open', onClick: () => void navigate(to) } : undefined
    toast[tone](text, { action, duration: lifetimeMs[tone] })
  }, [navigate])
}
