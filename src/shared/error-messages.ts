// Backend reasons a person can actually cause, in plain words. Anything not listed here is an internal check, so
// the caller shows a generic next step instead of the raw reason (which still goes to the console log).
const sameAs = {
  changed: 'This changed since you opened it. Refresh to see the latest version.',
  busyClip: 'This is still being worked on. Try again when it’s done.',
  outside: 'That time range is outside the recording.',
  noWebcam: 'This layout needs a webcam, and none was found in this recording.',
  inFrame: 'Keep every layer inside the frame.',
  tooSmall: 'That area is too small. Draw a larger one.',
  videoLink: 'Paste a link to a public YouTube video or Twitch VOD.',
  channel: 'Enter a YouTube @handle or channel ID, or a Twitch username.',
  notRetryable: 'This clip job can’t be retried.',
  editorBusy: 'The AI editor is still finishing a request. Try again in a minute.',
  image: 'Upload a WebP image, up to the size limit.',
  editorOffline: 'The AI editor isn’t available right now. Try again later.',
  unplayable: 'This recording isn’t available to play.',
} as const

const reasons: Record<string, string> = {
  'Paste a public YouTube channel, video or Twitch link': 'Paste a public YouTube channel, video or Twitch link.',
  'Could not find the channel. Check the link or try its channel page': 'ClipFarm couldn’t find that channel. Check the link, or paste the channel page itself.',
  'This channel belongs to another profile. Merge the profiles or unlink it there first': 'This channel belongs to another streamer. Merge the two, or unlink it there first.',
  'Clip already has pending work': sameAs.busyClip,
  'Clip revision is no longer current': sameAs.changed,
  'Review revision is no longer current': sameAs.changed,
  'Moment pick changed before admission': 'This moment changed. Pick it again.',
  'A removed clip cannot be retried': 'This clip was deleted, so it can’t be retried.',
  'Cancel active work and resolve pending invocations before removal': 'This is still being worked on. Cancel it first, then delete it.',
  'Cancel the recording scan before removal': 'Stop the scan first, then delete the recording.',
  'Matching clips changed. Review the updated selection before clearing': 'The clips in this range changed. Check them again, then clear.',
  'Choose two different streamers to merge': 'Choose two different streamers to merge.',
  'Choose a different editor to move waiting clip jobs to': 'Choose a different editor in Settings first.',
  'Configured watch capacity is exhausted': 'You’re already watching as many channels as ClipFarm can record at once.',
  'Artifact storage byte budget exhausted': 'Storage is full. Delete clips or recordings to make space.',
  'Source exceeds upload byte limit': 'This file is too large to upload.',
  'The preview could not be rendered': 'The preview couldn’t be made. Try again.',
  'The frame could not be read': 'This frame couldn’t be loaded. Try another point in the recording.',
  'Edit exceeds duration policy': 'This edit makes the clip too long.',
  'Edit interval outside source': sameAs.outside,
  'Requested window is outside the recording': sameAs.outside,
  'Select a window of at most 120 seconds': 'Choose a range of 2 minutes or less.',
  'Facecam layouts require supported webcam evidence': sameAs.noWebcam,
  'Reaction layout has no supported webcam proposal': sameAs.noWebcam,
  'Layout limit reached': 'You’ve reached the layout limit. Delete one to add another.',
  'Layout name is required': 'Give the layout a name.',
  'Panel must stay on the canvas': sameAs.inFrame,
  'Title band must stay on the canvas': sameAs.inFrame,
  'Region is too small to show': sameAs.tooSmall,
  'Region is too small for this source': sameAs.tooSmall,
  'Webcam box is too small': sameAs.tooSmall,
  'Webcam region is too small for the render profile': sameAs.tooSmall,
  'Paste a public HTTPS YouTube or Twitch link': sameAs.videoLink,
  'Use a public HTTPS YouTube video or Twitch VOD link': sameAs.videoLink,
  'Use a public YouTube video or Twitch VOD link': sameAs.videoLink,
  'Use a canonical YouTube channel ID/handle or lowercase Twitch login': sameAs.channel,
  'YouTube channel must be a canonical UC identifier or @handle': sameAs.channel,
  'Twitch channel must be a lowercase login': sameAs.channel,
  'Scan is already running': 'This recording is already being scanned.',
  'Run is not retryable': sameAs.notRetryable,
  'Run has no retryable stage': sameAs.notRetryable,
  'Reconcile ambiguous invocation before retry': sameAs.editorBusy,
  'Reconcile active or ambiguous invocation before resume': sameAs.editorBusy,
  'Wait for editorial calls to finish or reconcile an unresolved call': sameAs.editorBusy,
  'Upload a small WebP image': sameAs.image,
  'Upload a valid WebP image': sameAs.image,
  'Streamer name must be 1-200 characters': 'Streamer names can be up to 200 characters.',
  'Streamer notes must be at most 2000 characters': 'Notes can be up to 2,000 characters.',
  'A name or notes change is required': 'Change the name or notes first.',
  'Supply at least one edit or note': 'Make a change or add a note first.',
  'Notes must contain readable text': 'Add a note with some text.',
  'Title must be one line of readable text': 'Keep the title to one line.',
  'Post caption contains an invalid character': 'The caption has a character that can’t be used.',
  'The render date range must have a start before its end': 'The start date must come before the end date.',
  'Minimum duration exceeds maximum duration': 'The shortest length must be less than the longest.',
  'Select a streamer or unassigned recordings': 'Select a streamer or unassigned recordings.',
  'Stored secret could not be decrypted': 'Saved keys can’t be read. Enter them again.',
  'This model is not listed for a saved, checked key': 'Add and check a key for this model first.',
  'Only API models can be tested here': 'Only models that use your API keys can be tested.',
  'Monthly API token limit reached; raise it in Settings or wait for next month': 'This month’s API limit is reached. Raise it in Settings or wait until next month.',
  'Recording duration is unavailable': sameAs.unplayable,
  'The recording must be available for playback': sameAs.unplayable,
  'Codex CLI unavailable': sameAs.editorOffline,
  'Native Claude Code CLI unavailable': sameAs.editorOffline,
}

// Publishing refusals are written for the owner already (a Google account with no channel, a sign-in that expired),
// so they pass through as they are.
const publishingReasons = new Set([
  'Allow ClipFarm to upload videos on Google\'s page to connect a channel',
  'Approve this clip before publishing it',
  'Connect this channel again before publishing to it',
  'Could not reach YouTube',
  'Google did not accept this sign-in. Try connecting again',
  'Google did not allow ClipFarm to stay signed in. Try connecting again',
  'Google does not recognise this client ID and secret',
  'Google gave an unexpected answer',
  'Only the approved version of a clip can be published',
  'Paste the link of the Short on YouTube',
  'Sign-in must return to Night Studio on this computer',
  'That upload was cancelled. Publish the clip again to send it',
  'The description is too long once the credit line is added',
  'This channel needs to be connected again',
  'This clip is already going to another channel',
  'This clip is already published or queued for that channel',
  'This Google account has no YouTube channel',
  'This sign-in expired or was already used. Connect again',
  'This upload has already moved on',
  'This upload may already be on YouTube. Check your channel first',
  'ClipFarm\'s YouTube sign-in is not set up on this install',
  'Add your Google project\'s OAuth client under Keys first',
  'YouTube is busy right now',
  'YouTube\'s daily upload limit has been reached',
])
// YouTube's and Google's own refusals (a missing channel, a permission left unticked) name what to fix.
const googleAnswer = /^(YouTube|Google|This Google account|Allow ClipFarm)\b/
const credentialsMissing = /^(.+) credentials are not saved$/
// Adding a streamer whose channel is already someone's names that streamer.
const channelOwner = /^This channel already belongs to .{1,200}$/
// A provider's own answer to a key check or a paid call (Twitch refused this client ID, Anthropic credit is low)
// tells the person exactly what to fix, so those sentences pass through as they are.
const providerAnswer = /\b(refused (this|the)|is rate limiting requests|credit balance is too low|not allowed to list models)\b/

function asSentence(text: string) {
  const joined = text.replace(/; ([a-z])/g, (_, first: string) => `. ${first.toUpperCase()}`)
  return /[.!?]$/.test(joined) ? joined : `${joined}.`
}

export function friendlyReason(detail: string | undefined): string | undefined {
  if (!detail) return undefined
  const known = reasons[detail]
  if (known) return known
  // The backend ends each reason with a full stop.
  if (publishingReasons.has(detail.replace(/\.$/, '')) || googleAnswer.test(detail)) return asSentence(detail)
  const missing = credentialsMissing.exec(detail)
  if (missing) return `No ${missing[1]} keys are saved yet.`
  return providerAnswer.test(detail) || channelOwner.test(detail) ? asSentence(detail) : undefined
}
