import { createContext } from 'react'
import { ApiError, isConnectionError } from './api'

export const readinessQueryKey = ['readiness'] as const
export const BackendUnavailableContext = createContext(false)

export function isBackendNotReady(error: unknown) {
  return error instanceof ApiError && error.status === 503
}

export function isBackendOffline(error: unknown) {
  return isConnectionError(error) || isBackendNotReady(error)
}
