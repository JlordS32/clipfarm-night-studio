import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { WorkspaceNotice } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { publishingQuery } from './api'
import { isPaused, liveChannels, providerLabels, signInDaysLeft, signInEndingSoon } from './presentation'
import { reconnectRequest, useConnect } from './use-connect'
import { Button } from '@/components/ui/button'

// Publishing problems the owner has to act on: a channel to sign in again, a daily limit, an upload to check.
export function PublishingBanner() {
  const { data } = useQuery(publishingQuery)
  const connect = useConnect()
  const channels = liveChannels(data)
  const reconnect = channels.filter((channel) => channel.state === 'reconnect_required')
  const paused = channels.find((channel) => channel.state === 'connected' && isPaused(channel))
  const unconfirmed = data?.unconfirmed ?? []
  const ending = channels.filter((channel) => signInEndingSoon(channel))
  const pausedLabel = paused ? providerLabels[paused.provider] : ''
  const checkLabel = unconfirmed.every((item) => (item.channel_provider ?? 'youtube') === 'youtube') ? 'YouTube' : 'their platforms'
  return <>
    {ending.map((channel) => {
      const days = signInDaysLeft(channel) ?? 0
      return <WorkspaceNotice key={`ending-${channel.id}`} tone="quiet" label={`${channel.title} sign-in`}
        title={`${channel.title}’s ${providerLabels[channel.provider]} sign-in ends ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}.`}
        action={<Button size="sm" variant="outline" type="button" disabled={connect.isPending} onClick={() => connect.mutate(reconnectRequest(channel))}>Sign in again</Button>}>
        {channel.provider === 'youtube' && channel.client_mode === 'own' ? 'Set your Google project to In production so sign-ins stop expiring.' : 'Sign in again to keep uploading.'}
      </WorkspaceNotice>
    })}
    {reconnect.map((channel) => <WorkspaceNotice key={channel.id} label={`${channel.title} ${providerLabels[channel.provider]} channel`}
      title={`${channel.title} needs you to sign in to ${providerLabels[channel.provider]} again.`}
      action={<Button size="sm" variant="outline" type="button" disabled={connect.isPending} onClick={() => connect.mutate(reconnectRequest(channel))}>Sign in again</Button>}>
      Its uploads wait until then.
    </WorkspaceNotice>)}
    {paused && <WorkspaceNotice tone="quiet" title={`${pausedLabel}’s daily ${paused.provider === 'youtube' ? 'upload' : 'posting'} limit is reached.`}>
      Uploads carry on {dateLabel(paused.paused_until)}.
    </WorkspaceNotice>}
    {unconfirmed.length > 0 && <WorkspaceNotice label="Uploads to check"
      title={unconfirmed.length === 1 ? `Check whether “${unconfirmed[0].title ?? 'a clip'}” reached ${unconfirmed[0].channel_title}.`
        : `${unconfirmed.length} uploads need checking on ${checkLabel}.`}
      action={<Button size="sm" variant="outline" asChild><Link to={`/clips/${encodeURIComponent(unconfirmed[0].run_id)}`}>Check upload</Link></Button>}>
      The upload stopped without a clear answer, so ClipFarm won’t send it again until you say.
    </WorkspaceNotice>}
  </>
}
