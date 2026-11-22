import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'info' | 'error'
export type ToastInput = { text: string; tone?: ToastTone; to?: string; linkText?: string }

export const ToastContext = createContext<(toast: ToastInput) => void>(() => undefined)

export function useToast() {
  return useContext(ToastContext)
}
