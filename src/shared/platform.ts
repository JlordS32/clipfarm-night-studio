export type Platform = 'youtube' | 'twitch'

export const platformNames: Record<Platform, string> = { youtube: 'YouTube', twitch: 'Twitch' }

// The host itself or one of its subdomains: `m.youtube.com` counts, `notyoutube.com` does not.
const onHost = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`)

export function platformOf(url: string): Platform | undefined {
  const host = URL.parse(url)?.hostname ?? ''
  if (host === 'youtu.be' || onHost(host, 'youtube.com')) return 'youtube'
  if (onHost(host, 'twitch.tv')) return 'twitch'
  return undefined
}

const youtubeThumbnailHost = 'https://i.ytimg.com'
const validYoutubeId = /^[A-Za-z0-9_-]{11}$/

// YouTube's own still for a watch link. Twitch has no id-based still, so the scan's poster route finds one.
export function youtubeThumbnail(recordingUrl: string) {
  const url = URL.parse(recordingUrl)
  const id = url?.hostname === 'www.youtube.com' ? url.searchParams.get('v') : null
  return id && validYoutubeId.test(id) ? `${youtubeThumbnailHost}/vi/${id}/mqdefault.jpg` : undefined
}

export function recordingThumbnail(scan: { id: string; url: string }) {
  return youtubeThumbnail(scan.url) ?? (platformOf(scan.url) === 'twitch'
    ? `/v1/scans/${encodeURIComponent(scan.id)}/poster` : undefined)
}
