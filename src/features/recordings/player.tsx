import { useEffect, useState } from 'react'
import { Skeleton } from '../../shared/skeleton'
import { Link } from 'react-router'
import { externalUrl, offset } from '../../shared/presentation'
import type { Candidate } from './api'
import { VideoPlayer } from '../../shared/media-player'
import { EditorVerdict } from '../../shared/editor-verdict'
import { embedUrl, production, youtubeVideoId } from './presentation'

// Some uploaders turn off playback on other sites, and YouTube then never starts the embed. Waiting this long
// without the video loading, or an error from the player, swaps the spinner for a link to watch it on YouTube.
const embedTimeoutMs = 12_000
const millisecondsPerSecond = 1000

function YoutubeMoment({ youtube, moment, title, external }: {
  youtube: string; moment: Candidate; title: string; external: string | undefined
}) {
  const [state, setState] = useState<'loading' | 'ready' | 'blocked'>('loading')
  useEffect(() => {
    const timer = window.setTimeout(() => setState((current) => current === 'loading' ? 'blocked' : current), embedTimeoutMs)
    return () => window.clearTimeout(timer)
  }, [])
  if (state === 'blocked') {
    return <div className="grid aspect-video place-items-center bg-black p-6 text-center" role="status">
      <div className="grid max-w-sm justify-items-center gap-3">
        <p className="text-sm">YouTube will not play this video inside ClipFarm. The uploader may have turned off playback on other sites.</p>
        {external && <a className="font-medium text-ink underline-offset-4 hover:underline" href={external} target="_blank" rel="noreferrer">
          Watch {title} on YouTube ↗
        </a>}
      </div>
    </div>
  }
  return <div className="relative" data-testid="moment-player" data-youtube={youtube} data-start={Math.floor(moment.start_ms / millisecondsPerSecond)} data-end={Math.ceil(moment.end_ms / millisecondsPerSecond)}>
    <VideoPlayer className="w-full" source={{ youtube }} title={`Moment ${title}`} autoPlay
      clipStartTime={Math.floor(moment.start_ms / millisecondsPerSecond)} clipEndTime={Math.ceil(moment.end_ms / millisecondsPerSecond)}
      onReady={() => setState('ready')} onFailed={() => setState('blocked')} />
    {state === 'loading' && <Skeleton className="pointer-events-none absolute inset-0 z-10 rounded-none" />}
  </div>
}

export function MomentPlayer({ recordingUrl, moment }: { recordingUrl: string; moment: Candidate | undefined }) {
  if (!moment) {
    return <div className="grid aspect-video place-items-center rounded-lg border border-line bg-panel text-sm text-muted-foreground">
      Moments play here once the scan finds them.
    </div>
  }
  const youtube = youtubeVideoId(recordingUrl)
  const source = youtube ? undefined : embedUrl(recordingUrl, moment.start_ms, moment.end_ms)
  const external = externalUrl(moment.preview_url)
  const status = production(moment)
  const title = `${offset(moment.start_ms)} to ${offset(moment.end_ms)}`

  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-panel">
      {youtube
        ? <YoutubeMoment key={moment.id} youtube={youtube} moment={moment} title={title}
            external={external ?? externalUrl(`https://www.youtube.com/watch?v=${youtube}&t=${Math.floor(moment.start_ms / millisecondsPerSecond)}s`)} />
        : source
        ? <iframe key={moment.id} className="aspect-video w-full bg-black" src={source} title={`Moment ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        : <p className="grid aspect-video place-items-center p-6 text-sm text-muted-foreground">This recording cannot be embedded.</p>}
      <figcaption className="grid gap-1 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-medium tabular-nums">{title}</span>
          {external && <a className="text-muted-foreground hover:text-ink" href={external} target="_blank" rel="noreferrer">Open on site ↗</a>}
        </div>
        {status?.clipReady && moment.run_id && <Link className="font-medium text-ink underline-offset-4 hover:underline" to={`/clips/${encodeURIComponent(moment.run_id)}`}>Watch the clip made from this moment →</Link>}
        {status && !status.clipReady && moment.run?.editorial && <EditorVerdict verdict={moment.run.editorial} />}
      </figcaption>
    </figure>
  )
}
