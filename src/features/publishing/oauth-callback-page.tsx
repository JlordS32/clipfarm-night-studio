import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { CommandError } from '../../shared/feedback'
import { useToast } from '../../shared/use-toast'
import { finishConnect, type SignInProvider } from './api'
import { providerLabels } from './presentation'
import { Button } from '@/components/ui/button'

const settingsPath = '/settings/publishing'
const signIns: readonly SignInProvider[] = ['youtube', 'tiktok', 'meta']
const headings: Record<SignInProvider, string> = { youtube: 'Connect YouTube', tiktok: 'Connect TikTok', meta: 'Connect Instagram and Facebook' }
const sites: Record<SignInProvider, string> = { youtube: 'Google', tiktok: 'TikTok', meta: 'Facebook' }

// Where a platform returns after its sign-in. The code is handed to the backend once and wiped from the address
// bar, so it is not kept in history or shared by copying the link.
export function OAuthCallbackPage() {
  const { provider: requested } = useParams()
  const provider = signIns.find((item) => item === requested) ?? 'youtube'
  const [result] = useState(() => {
    const query = new URLSearchParams(window.location.search)
    return { code: query.get('code'), state: query.get('state'), error: query.get('error') }
  })
  const started = useRef(false)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const notify = useToast()
  const finish = useMutation({
    mutationFn: ({ code, state }: { code: string; state: string }) => finishConnect(provider, code, state),
    onSuccess: ({ channels }) => {
      notify({ text: channels.length === 1 ? `Connected ${channels[0].title}`
        : `Connected ${channels.length} ${providerLabels[provider]} channels` })
      void navigate(settingsPath, { replace: true })
    },
    meta: { silentErrors: true },
    onSettled: () => cache.invalidateQueries({ queryKey: ['publishing'] }),
  })

  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname)
    // Strict mode runs effects twice in development; a code can only be redeemed once.
    if (started.current || !result.code || !result.state || result.error) return
    started.current = true
    finish.mutate({ code: result.code, state: result.state })
  }, [finish, result])

  const cancelled = result.error === 'access_denied'
  const failed = Boolean(result.error) || !result.code || !result.state
  return <section className="grid max-w-xl gap-3" aria-labelledby="oauth-heading">
    <h1 id="oauth-heading" className="text-3xl font-medium">{headings[provider]}</h1>
    {failed && <p>{cancelled ? `You cancelled the ${sites[provider]} sign-in, so nothing was connected.` : `${sites[provider]} didn’t finish the sign-in. Try connecting again.`}</p>}
    {!failed && finish.isPending && <p role="status" className="text-muted-foreground">Connecting your {provider === 'youtube' ? 'channel' : 'account'}…</p>}
    <CommandError error={finish.error} />
    {(failed || finish.isError) && <Button asChild className="justify-self-start"><Link to={settingsPath}>Back to Publishing settings</Link></Button>}
  </section>
}
