import { dateLabel } from '../../shared/presentation'
import type { Channel, Provider, Publication, PublishingOverview, SignInProvider, Visibility } from './api'

export const providerLabels: Record<Provider | SignInProvider, string> = {
  youtube: 'YouTube', tiktok: 'TikTok', facebook: 'Facebook', instagram: 'Instagram', meta: 'Meta',
}
export const visibilityLabels: Record<Visibility, string> = { private: 'Private', unlisted: 'Unlisted', public: 'Public' }
export const visibilityOptions = (Object.keys(visibilityLabels) as Visibility[]).map((value) => ({ value, label: visibilityLabels[value] }))
// TikTok's own words for who sees a post.
const tiktokVisibility: Record<Visibility, string> = { private: 'Only me', unlisted: 'Friends', public: 'Everyone' }
const platformVisibility: Record<Provider, readonly Visibility[]> = {
  youtube: ['private', 'unlisted', 'public'], tiktok: ['private', 'unlisted', 'public'], facebook: ['public'], instagram: ['public'],
}

export function visibilityChoices(provider: Provider, offered?: readonly Visibility[]) {
  return (offered ?? platformVisibility[provider]).map((value) => ({
    value, label: provider === 'tiktok' ? tiktokVisibility[value] : visibilityLabels[value],
  }))
}

// Where a published post opens: the platform's own link, or a YouTube Short from its ID.
export function postUrl(publication: Publication) {
  if (publication.public_url) return publication.public_url
  return (publication.channel_provider ?? 'youtube') === 'youtube' && publication.video_id ? shortUrl(publication.video_id) : undefined
}
export const privateUploadsNote = 'YouTube posts each upload with the visibility you choose. Your channel’s own upload settings can still keep a video private.'
export const rightsNote = 'You’re responsible for what you publish. ClipFarm credits the streamer and links the original stream in every description, and only uploads clips you approved.'

const percent = 100

const clockTime = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

// A reset time as the clock shows it, with the day when it isn't today.
export function timeLabel(timestamp: string, now = new Date()) {
  const moment = new Date(timestamp)
  return moment.toDateString() === now.toDateString() ? `at ${clockTime.format(moment)}` : dateLabel(timestamp)
}

// Why a channel is waiting, in the owner's words.
export function pauseNote(channel: Channel) {
  const label = providerLabels[channel.provider]
  const resume = dateLabel(channel.paused_until)
  if (channel.pause_reason === 'channel_upload_limit') {
    return `${label} says this channel reached its own upload limit, which is lower for new or unverified channels. ClipFarm tries again ${resume}.`
  }
  return `${label}’s daily ${channel.provider === 'youtube' ? 'upload quota for the app' : 'posting limit'} is used up. Uploads resume ${resume}.`
}

export function isPaused(channel: Channel, now = Date.now()) {
  return channel.paused_until !== null && new Date(channel.paused_until).getTime() > now
}

const dayMs = 24 * 60 * 60 * 1000
// Two days' notice is enough to sign in again before uploads stop.
const signInWarningDays = 2

// Whole days until a channel's Google sign-in ends by itself, or undefined when it has no limit.
export function signInDaysLeft(channel: Channel, now = Date.now()) {
  if (!channel.sign_in_expires_at) return undefined
  return Math.max(0, Math.ceil((new Date(channel.sign_in_expires_at).getTime() - now) / dayMs))
}

export function signInEndingSoon(channel: Channel, now = Date.now()) {
  const days = signInDaysLeft(channel, now)
  return channel.state === 'connected' && days !== undefined && days <= signInWarningDays
}

export function signInNote(channel: Channel, now = Date.now()) {
  const days = signInDaysLeft(channel, now)
  if (days === undefined) return ''
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`
  const fix = channel.provider !== 'youtube' ? 'Connect again before then to keep posting.'
    : channel.client_mode === 'own' ? 'Set your Google project to In production to stop this.'
      : 'ClipFarm’s Google app is in testing, so sign-ins last 7 days.'
  return `Sign-in ends ${when}. ${fix}`
}

export function liveChannels(overview: PublishingOverview | undefined) {
  return overview?.channels.filter((channel) => channel.state !== 'disconnected') ?? []
}

// One line for where an upload is, in the words of the clip page.
export function publicationStatus(publication: Publication) {
  switch (publication.state) {
    case 'queued': return isScheduled(publication) ? `Scheduled for ${dateLabel(publication.scheduled_for)}` : 'Waiting to upload'
    case 'uploading': {
      const size = publication.size_bytes
      return size ? `Uploading ${Math.floor(publication.bytes_sent / size * percent)}%` : 'Uploading'
    }
    case 'processing': return `Processing on ${providerLabels[publication.channel_provider ?? 'youtube']}`
    case 'published': return publication.private_locked ? `Published, kept private by ${providerLabels[publication.channel_provider ?? 'youtube']}` : `Published${publication.applied_privacy ? `, ${publication.applied_privacy}` : ''}`
    case 'failed': return publication.error_message ?? 'Upload failed'
    case 'cancelled': return 'Cancelled'
    case 'unconfirmed': return 'Check your channel: ClipFarm couldn’t tell whether this upload finished'
  }
}

// Waiting for a time the owner chose, rather than for its turn in the queue.
export function isScheduled(publication: Publication, now = Date.now()) {
  return publication.state === 'queued' && !!publication.scheduled_for && new Date(publication.scheduled_for).getTime() > now
}

// A datetime-local value for a moment, in the browser's own time zone.
export function localInputValue(date: Date) {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return shifted.toISOString().slice(0, 16)
}

export function shortUrl(videoId: string) {
  return `https://youtube.com/shorts/${encodeURIComponent(videoId)}`
}

export function tagList(text: string) {
  return [...new Set(text.split(',').map((tag) => tag.trim()).filter(Boolean))]
}

const quarterHourMinutes = 15

// The next quarter hour at least an hour away, as a local `YYYY-MM-DDTHH:mm` value.
export function suggestedPublishTime(now = new Date()) {
  const next = new Date(now.getTime() + 60 * 60 * 1000)
  next.setMinutes(Math.ceil(next.getMinutes() / quarterHourMinutes) * quarterHourMinutes, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`
}
