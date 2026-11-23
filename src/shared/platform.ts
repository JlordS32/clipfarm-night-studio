export type Platform = 'youtube' | 'twitch'

export const platformNames: Record<Platform, string> = { youtube: 'YouTube', twitch: 'Twitch' }

export function platformOf(url: string): Platform | undefined {
  const host = URL.parse(url)?.hostname ?? ''
  if (host === 'youtu.be' || host.endsWith('youtube.com')) return 'youtube'
  if (host.endsWith('twitch.tv')) return 'twitch'
  return undefined
}

const youtubeThumbnailHost = 'https://i.ytimg.com'
const validYoutubeId = /^[A-Za-z0-9_-]{11}$/

// YouTube's own still for a watch link; Twitch VODs have no thumbnail without an API key.
export function youtubeThumbnail(recordingUrl: string) {
  const url = URL.parse(recordingUrl)
  const id = url?.hostname === 'www.youtube.com' ? url.searchParams.get('v') : null
  return id && validYoutubeId.test(id) ? `${youtubeThumbnailHost}/vi/${id}/mqdefault.jpg` : undefined
}
