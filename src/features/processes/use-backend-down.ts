import { useEffect, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isConnectionError } from '../../shared/api'
import { isBackendNotReady, isBackendOffline } from '../../shared/backend-status'
import { dismissConnectionError } from '../../shared/query-client'
import { readinessQuery } from './api'

// One explanation for a backend that is down or not ready, so pages do not each fail with their own message.
export function useBackendStatus() {
  const { error, isSuccess, isFetching, refetch } = useQuery(readinessQuery)
  const cache = useQueryClient()
  const wasDown = useRef(false)
  const state = !error ? undefined : isBackendNotReady(error) ? 'not-ready'
    : isConnectionError(error) ? 'unreachable' : 'check-failed'
  const offline = isBackendOffline(error)
  useEffect(() => {
    if (offline) {
      wasDown.current = true
      dismissConnectionError()
    }
    else if (isSuccess && wasDown.current) {
      wasDown.current = false
      void cache.invalidateQueries({ predicate: query => isConnectionError(query.state.error) })
    }
  }, [cache, isSuccess, offline])
  return { state, offline, checking: isFetching, retry: refetch }
}
