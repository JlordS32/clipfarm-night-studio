import { Link } from 'react-router'
import { externalUrl, offset } from '../../shared/presentation'
import type { Candidate } from './api'
import { VideoPlayer } from '../../shared/media-player'
import { embedUrl, production, youtubeVideoId } from './presentation'
import { MomentChatWords, MomentSignals } from './detection-evidence'

export function MomentPlayer({ recordingUrl, moment }: { recordingUrl: string; moment: Candidate | undefined }) {
  if (!moment) {
    return <div className="grid aspect-video place-items-center rounded-lg border border-line bg-panel text-sm text-muted-foreground">
      Moments play here once the scan finds them.
    </div>
  }
  const youtube = youtubeVideoId(recordingUrl)
  const source = youtube ? undefined : embedUrl(recordingUrl, moment.start_ms, moment.end_ms)
  const millisecondsPerSecond = 1000
  const external = externalUrl(moment.preview_url)
  const status = production(moment)
  const title = `${offset(moment.start_ms)} to ${offset(moment.end_ms)}`

  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-panel">
      {youtube
        ? <div data-testid="moment-player" data-youtube={youtube} data-start={Math.floor(moment.start_ms / millisecondsPerSecond)} data-end={Math.ceil(moment.end_ms / millisecondsPerSecond)}>
            <VideoPlayer key={moment.id} className="w-full" source={{ youtube }} title={`Moment ${title}`} autoPlay
              clipStartTime={Math.floor(moment.start_ms / millisecondsPerSecond)} clipEndTime={Math.ceil(moment.end_ms / millisecondsPerSecond)} />
          </div>
        : source
        ? <iframe key={moment.id} className="aspect-video w-full bg-black" src={source} title={`Moment ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : <p className="grid aspect-video place-items-center p-6 text-sm text-muted-foreground">This recording cannot be embedded.</p>}
      <figcaption className="grid gap-1 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-medium">
            <span>{title}</span><MomentSignals moment={moment} />
          </span>
          {external && <a className="text-muted-foreground hover:text-ink" href={external} target="_blank" rel="noreferrer">Open on site ↗</a>}
        </div>
        {moment.evidence.summary && <p className="text-muted-foreground">{moment.evidence.summary}</p>}
        <MomentChatWords moment={moment} />
        {status?.clipReady && moment.run_id && <Link className="font-medium text-ink underline-offset-4 hover:underline" to={`/clips/${encodeURIComponent(moment.run_id)}`}>Watch the clip made from this moment →</Link>}
      </figcaption>
    </figure>
  )
}
