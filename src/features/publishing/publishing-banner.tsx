import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { WorkspaceNotice } from '../../shared/feedback'
import { dateLabel } from '../../shared/presentation'
import { publishingQuery } from './api'
import { isPaused, liveChannels } from './presentation'
import { useConnectYouTube } from './use-connect'
import { Button } from '@/components/ui/button'

// Publishing problems the owner has to act on: a channel to sign in again, the daily limit, an upload to check.
export function PublishingBanner() {
  const { data } = useQuery(publishingQuery)
  const connect = useConnectYouTube()
  const channels = liveChannels(data)
  const reconnect = channels.filter((channel) => channel.state === 'reconnect_required')
  const paused = channels.find((channel) => channel.state === 'connected' && isPaused(channel))
  const unconfirmed = data?.unconfirmed ?? []
  return <>
    {reconnect.map((channel) => <WorkspaceNotice key={channel.id} label={`${channel.title} YouTube channel`}
      title={`${channel.title} needs you to sign in to YouTube again.`}
      action={<Button size="sm" variant="outline" type="button" disabled={connect.isPending} onClick={() => connect.mutate(channel.client_mode)}>Sign in again</Button>}>
      Its uploads wait until then.
    </WorkspaceNotice>)}
    {paused && <WorkspaceNotice tone="quiet" title="YouTube’s daily upload limit is reached.">
      Uploads carry on {dateLabel(paused.paused_until)}.
    </WorkspaceNotice>}
    {unconfirmed.length > 0 && <WorkspaceNotice label="Uploads to check"
      title={unconfirmed.length === 1 ? `Check whether “${unconfirmed[0].title ?? 'a clip'}” reached ${unconfirmed[0].channel_title}.`
        : `${unconfirmed.length} uploads need checking on YouTube.`}
      action={<Button size="sm" variant="outline" asChild><Link to={`/clips/${encodeURIComponent(unconfirmed[0].run_id)}`}>Check upload</Link></Button>}>
      The upload stopped without a clear answer, so ClipFarm won’t send it again until you say.
    </WorkspaceNotice>}
  </>
}
