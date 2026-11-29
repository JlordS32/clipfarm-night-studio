import { useMutation } from '@tanstack/react-query'
import { signInFor, startConnect, type ClientMode, type Provider, type SignInProvider } from './api'

type ConnectRequest = { provider: SignInProvider; mode: ClientMode }

// Starts a sign-in and leaves for the platform's page, which returns to the callback page with the result.
export function useConnect() {
  return useMutation({
    mutationFn: ({ provider, mode }: ConnectRequest) => startConnect(provider, mode),
    onSuccess: ({ url }) => window.location.assign(url),
    meta: { silentErrors: true },
  })
}

// Signing a channel in again goes through the sign-in that connected it: a Facebook Page or Instagram account
// through Meta.
export function reconnectRequest(channel: { provider: Provider; client_mode: ClientMode }): ConnectRequest {
  return { provider: signInFor[channel.provider], mode: channel.client_mode }
}
