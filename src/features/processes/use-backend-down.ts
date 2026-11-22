import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../shared/api'
import { readinessQuery } from './api'

const notReady = 503

// One explanation for a backend that is down or not ready, so pages do not each fail with their own message.
export function useBackendDown() {
  const { error } = useQuery(readinessQuery)
  if (!error) return undefined
  return error instanceof ApiError && error.status === notReady ? 'not-ready' : 'unreachable'
}
