import { z } from 'zod'

const youtubeId = /^[A-Za-z0-9_-]{11}$/
const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])
const twitchHosts = new Set(['twitch.tv', 'www.twitch.tv'])

export const recordingFields = z.object({
  url: z.string().trim().max(2000).refine((value) => {
    const url = URL.parse(value)
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return false
    const host = url.hostname
    if (youtubeHosts.has(host) && url.pathname === '/watch') {
      const ids = url.searchParams.getAll('v')
      return ids.length === 1 && youtubeId.test(ids[0])
    }
    return (youtubeHosts.has(host) && /^\/(?:shorts|live)\/[A-Za-z0-9_-]{11}$/.test(url.pathname)) ||
      (host === 'youtu.be' && youtubeId.test(url.pathname.slice(1))) ||
      (twitchHosts.has(host) && /^\/videos\/[0-9]{1,30}$/.test(url.pathname))
  }, 'Use a public YouTube recording or Twitch VOD URL.'),
  model: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/, 'Enter a configured model identifier.'),
})
