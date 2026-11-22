import '@vidstack/react/player/styles/default/theme.css'
import '@vidstack/react/player/styles/default/layouts/video.css'
import type { Ref } from 'react'
import { MediaPlayer, MediaProvider, type MediaPlayerInstance } from '@vidstack/react'
import { DefaultVideoLayout, defaultLayoutIcons } from '@vidstack/react/player/layouts/default'

// A registered artifact (served without a file extension, so its type is given) or a YouTube video ID.
type Source = { file: string } | { youtube: string }

type VideoPlayerProps = {
  source: Source
  title: string
  className?: string
  playerRef?: Ref<MediaPlayerInstance>
  muted?: boolean
  autoPlay?: boolean
  // Width over height, for example '9/16' for a vertical clip; Vidstack otherwise assumes 16/9.
  aspectRatio?: string
  // Clip bounds in seconds; the timeline then covers only that window (YouTube moments).
  clipStartTime?: number
  clipEndTime?: number
  onReady?: () => void
  onFailed?: () => void
  onTime?: (seconds: number) => void
}

// The app's one video player: Vidstack's default layout in Carbon colours (see .media-carbon in carbon.css).
export function VideoPlayer({ source, title, className, playerRef, muted, autoPlay, aspectRatio, clipStartTime, clipEndTime, onReady, onFailed, onTime }: VideoPlayerProps) {
  const src = 'file' in source ? { src: source.file, type: 'video/mp4' as const } : `youtube/${source.youtube}`
  // Clip bounds are passed only when set: an explicit undefined makes Vidstack treat the duration as unbounded (live).
  const clip = clipStartTime === undefined || clipEndTime === undefined ? {} : { clipStartTime, clipEndTime }
  return (
    // Vidstack's stylesheet is unlayered and sizes the player to its container, so sizing classes go on a wrapper.
    <div className={className}>
    <MediaPlayer ref={playerRef} className="media-carbon" src={src} title={title} playsInline
      muted={muted} autoPlay={autoPlay} aspectRatio={aspectRatio} streamType="on-demand" {...clip}
      onLoadedMetadata={() => onReady?.()} onError={() => onFailed?.()}
      onTimeUpdate={onTime ? (detail) => onTime(detail.currentTime) : undefined}>
      <MediaProvider />
      <DefaultVideoLayout icons={defaultLayoutIcons} />
    </MediaPlayer>
    </div>
  )
}
