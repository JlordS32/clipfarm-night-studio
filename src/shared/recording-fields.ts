import { z } from 'zod'
import { modelIdentifier } from './model-identifier'

const youtubeId = /^[A-Za-z0-9_-]{11}$/
const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const twitchHosts = new Set(['twitch.tv', 'www.twitch.tv', 'm.twitch.tv'])
const twitchVodPath = /^\/(?:videos|[a-zA-Z0-9_]{1,25}\/v(?:ideo)?)\/[0-9]{1,30}\/?$/
const httpsAuthorityAndPath = /^https:\/\/([^/?#]+)([^?#]*)/i

export const recordingFields = z.object({
  url: z.string().trim().max(2000).refine((value) => {
    const url = URL.parse(value)
    const raw = httpsAuthorityAndPath.exec(value)
    if (!url || !raw || url.protocol !== 'https:' || raw[1].toLowerCase() !== url.hostname) return false
    const host = url.hostname
    const path = raw[2]
    if (youtubeHosts.has(host) && path === '/watch') {
      const ids = url.searchParams.getAll('v')
      return ids.length === 1 && youtubeId.test(ids[0])
    }
    return (youtubeHosts.has(host) && /^\/(?:shorts|live)\/[A-Za-z0-9_-]{11}$/.test(path)) ||
      (host === 'youtu.be' && youtubeId.test(path.slice(1))) ||
      (twitchHosts.has(host) && twitchVodPath.test(path))
  }, 'Use a public YouTube recording or Twitch VOD URL.'),
  model: z.string().trim().regex(modelIdentifier, 'Enter a configured model identifier.'),
})
