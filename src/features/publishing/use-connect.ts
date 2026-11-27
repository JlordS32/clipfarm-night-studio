import { useMutation } from '@tanstack/react-query'
import { startConnect, type ClientMode } from './api'

// Starts a Google sign-in and leaves for Google's page; Google returns to the callback page with the result.
export function useConnectYouTube() {
  return useMutation({
    mutationFn: (mode: ClientMode) => startConnect(mode),
    onSuccess: ({ url }) => window.location.assign(url),
    meta: { silentErrors: true },
  })
}
