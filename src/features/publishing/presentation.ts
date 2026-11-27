import type { Channel, Publication, PublishingOverview, Visibility } from './api'

export const visibilityLabels: Record<Visibility, string> = { private: 'Private', unlisted: 'Unlisted', public: 'Public' }
export const visibilityOptions = (Object.keys(visibilityLabels) as Visibility[]).map((value) => ({ value, label: visibilityLabels[value] }))
export const privateUploadsNote = 'Until the Google project passes YouTube’s audit, YouTube keeps every upload private, and it can’t be made public later. Download a clip to post it publicly yourself.'
export const rightsNote = 'You’re responsible for what you publish. ClipFarm credits the streamer and links the original stream in every description, and only uploads clips you approved.'

const percent = 100

export function isPaused(channel: Channel, now = Date.now()) {
  return channel.paused_until !== null && new Date(channel.paused_until).getTime() > now
}

export function liveChannels(overview: PublishingOverview | undefined) {
  return overview?.channels.filter((channel) => channel.state !== 'disconnected') ?? []
}

// One line for where an upload is, in the words of the clip page.
export function publicationStatus(publication: Publication) {
  switch (publication.state) {
    case 'queued': return 'Waiting to upload'
    case 'uploading': {
      const size = publication.size_bytes
      return size ? `Uploading ${Math.floor(publication.bytes_sent / size * percent)}%` : 'Uploading'
    }
    case 'processing': return 'Processing on YouTube'
    case 'published': return publication.private_locked ? 'Published, kept private by YouTube' : `Published${publication.applied_privacy ? `, ${publication.applied_privacy}` : ''}`
    case 'failed': return publication.error_message ?? 'Upload failed'
    case 'cancelled': return 'Cancelled'
    case 'unconfirmed': return 'Check your channel: ClipFarm couldn’t tell whether this upload finished'
  }
}

export function shortUrl(videoId: string) {
  return `https://youtube.com/shorts/${encodeURIComponent(videoId)}`
}

export function tagList(text: string) {
  return [...new Set(text.split(',').map((tag) => tag.trim()).filter(Boolean))]
}
