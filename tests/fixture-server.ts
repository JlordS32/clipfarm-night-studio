import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFileSync } from 'node:fs'
import { nightStudioServer } from '../server/night-studio-server.ts'
import { localHost } from '../server/gateway.ts'

const port = 4183
const token = 'synthetic-owner-token-for-tests-only'
const signInCode = 'clipfarmTestCode0123456789abcdef'
const timestamp = '2026-11-21T00:00:00+00:00'
const runId = 'sample-run'
const url = 'https://www.youtube.com/watch?v=iatsOnNoLiI'
const secondMomentUrl = `${url}&t=30`
const media = readFileSync(new URL('./fixture.mp4', import.meta.url))
const still = readFileSync(new URL('./fixture.jpg', import.meta.url))
let revision = 1
let revisionConflict = true
let importKey: string | undefined
let rejectImport = true
let stillDeleted = false
// The still clip goes to the archive first; only from there can it be deleted for good.
let stillArchived = false
const reviews: { id: number; revision_id: number; action: string; created_at: string }[] = []
const approvedRevision = () => reviews.findLast((review) => review.revision_id === revision)?.action === 'approve' ? revision : null
const run = {
  id: runId, state: 'succeeded', disposition: 'keep', current_revision_id: 1, created_at: timestamp,
  source_metadata: { credit: { creator: 'Fixture creator', original_url: url }, video_link: { start_ms: 0, end_ms: 10000, url }, origin: { scan_id: 'recording-one' }, media_artifact_id: 'b'.repeat(64) },
  jobs: [{ id: 1, stage: 'assess', status: 'done', attempts: 1, revision: 0 }], invocations: [],
}
const artifact = 'b'.repeat(64)
const stillArtifact = 'c'.repeat(64)
const scan = {
  id: 'recording-one', state: 'partial', url, model: 'fixture-model', creator: 'Fixture recording', name: null as string | null,
  profile_id: 'streamer-one' as string | null,
  created_at: timestamp, duration_ms: 120000,
  reason: 'coverage_gaps', scanned_through_ms: 60000, scan_end_ms: 90000, candidate_count: 2,
  coverage: [[0, 60000]], gaps: [{ start_ms: 60000, end_ms: 90000, reason: 'source_unavailable' }],
  webcam_box: null as Record<string, number> | null, webcam_box_origin: null as string | null, webcam_preview_artifact_id: artifact,
  clip_layout: null as string | null,
}
let picked = false
let accountState = 'waiting_quota'
let claudeSignedIn = false
const credentialModes = { codex: 'dedicated', claude: 'shared' }
const editRequests: { id: number; base_revision_id: number; changes: Record<string, unknown>; created_at: string; revision: number; state: string; attempts: number; published_revision_id: number | null }[] = []
const streamHeartbeatMs = 10_000
const fixtureChangeMs = 2_000
const streamLifetimeMs = 50_000
const jobStates: Record<string, string> = { 'fixture-running': 'running', 'fixture-failed': 'failed' }
let servedWaiting = false
let createdScan = false
let watch = {
  id: 'watch-one', provider: 'youtube', channel_id: '@fixture', enabled: true, candidate_enabled: true,
  observed_state: 'live', last_success_at: timestamp, stale: false, capture_intent: true,
  profile_id: 'streamer-one', intent_reason: 'eligible_live',
  observation: { category: 'Grand Theft Auto VI', viewers: 1820 },
  config: { provider: 'youtube', channel_id: '@fixture', creator: 'Fixture watch', model: 'fixture-model', enabled: true,
    candidate_enabled: true, allowed_categories: [], online_poll_seconds: 60, offline_confirmations: 2,
    transition_grace_seconds: 120, stale_after_seconds: 180 },
}
const streamer = {
  id: 'streamer-one', name: 'Fixture creator', notes: null as string | null, provider: 'youtube', channel_id: '@fixture',
  avatar_url: null as string | null, has_custom_avatar: false,
  recording_count: 1, clip_count: 1, watch_count: 1, created_at: timestamp, updated_at: timestamp,
}
let nextChannel = 1
const streamerChannels = [{
  id: 'channel-one', provider: 'youtube', channel_id: '@fixture',
  url: 'https://www.youtube.com/@fixture',
}]
let extraWatch: typeof watch | undefined
// A streamer the owner adds from a channel link.
let addedStreamer: (typeof streamer & { channel_count: number }) | undefined
// Automation rules as the backend keeps them: validated, versioned and ordered.
type FixtureRule = { id: string; name: string; profile_id: string | null; position: number; enabled: boolean; version: number
  conditions: Record<string, unknown>; actions: Record<string, unknown>; updated_at: string }
const automatedProfiles: Record<string, boolean> = {}
let automationRules: FixtureRule[] = []
let nextRule = 1
const ruleConditions = { platforms: [], categories_include: [], categories_exclude: [], title_includes: [], title_excludes: [],
  days: [], start_hour: null, end_hour: null, timezone: 'UTC', min_viewers: null, min_minutes_live: null }
const ruleActions = { record: true, clip_mode: 'editor', clips_per_hour: 6, review: 'owner', publish_channel_ids: [] }
let operational = {
  default_clip_layout: 'auto',
  source_quality: 1080,
  editorial_runtime: 'codex-tool-free-v1',
  editorial_enabled: true, editorial_naming: true, live_enabled: false, default_model: 'gpt-5.6-sol', manual_max_clips: 20, max_running_scans: 1,
  max_running_prepare: 1, max_running_render: 1, max_running_media: 2,
}
const environment = {
  database: '127.0.0.1:5432/clipfarm', api_token_configured: true, twitch_credentials_configured: false,
  storage_limit_bytes: 5368709120, upload_limit_bytes: 134217728, editorial_runtime: 'codex-tool-free-v1',
  detector_id: 'heuristic-v1', ranker_id: 'source-relative-v1',
}
const claudeRuntime = 'claude-tool-free-v1'
let bulkCleared = false
const clearSelection = 'a'.repeat(64)
const editorialModels = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
]

function editorialProvider(provider: 'codex' | 'claude') {
  const isCodex = provider === 'codex'
  const version = isCodex ? '0.154.0' : '2.1.331'
  return {
    provider, credential_mode: credentialModes[provider], cli_version: version,
    pinned_cli_version: version, version_matches: true, signed_in: isCodex || claudeSignedIn,
    plan_type: isCodex ? 'chatgpt' : claudeSignedIn ? 'pro' : null, checked_at: timestamp,
    error_code: null, runtimes: [isCodex ? environment.editorial_runtime : claudeRuntime],
    admission: { state: isCodex ? accountState : 'ready' },
  }
}

// Twitch keys as the backend reports them: never the secret, only its last four characters.
let twitchKeys: { client_id: string; last_four: string } | null = null
function twitchGroup() {
  const saved = twitchKeys
  return {
    group: 'twitch', label: 'Twitch', configured: saved !== null,
    fields: [
      { name: 'client_id', label: 'Client ID', secret: false, configured: saved !== null, ...(saved ? { value: saved.client_id, last_four: null } : {}) },
      { name: 'client_secret', label: 'Client secret', secret: true, configured: saved !== null, ...(saved ? { last_four: saved.last_four } : {}) },
    ],
    managed: saved ? [{ name: 'app_token', expires_at: '2026-12-25T12:00:00Z' }] : [],
    checked_at: saved ? timestamp : null,
    check: saved ? { ok: true, message: 'Twitch accepted these credentials' } : null,
  }
}

// The owner's own TikTok and Meta apps, never saved in the fixture.
function appGroup(group: string, label: string, idField: [string, string], secretField: [string, string]) {
  return {
    group, label, configured: false,
    fields: [
      { name: idField[0], label: idField[1], secret: false, configured: false },
      { name: secretField[0], label: secretField[1], secret: true, configured: false },
    ],
    managed: [], checked_at: null, check: null,
  }
}

let anthropicKeyLastFour: string | null = null
const anthropicModels = [{ id: 'api:anthropic/claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (Anthropic API)' }]
function anthropicGroup() {
  const saved = anthropicKeyLastFour !== null
  return {
    group: 'anthropic', label: 'Anthropic API', configured: saved,
    fields: [{ name: 'api_key', label: 'API key', secret: true, configured: saved, ...(saved ? { last_four: anthropicKeyLastFour } : {}) }],
    managed: saved ? [{ name: 'models', expires_at: null }] : [],
    checked_at: saved ? timestamp : null,
    check: saved ? { ok: true, message: 'Anthropic accepted this key; 1 models can edit' } : null,
  }
}

let compatibleBaseUrl: string | null = null
let compatibleTested = false
let compatibleLimit: number | null = null
const compatibleModel = { id: 'api:compatible/llava', label: 'llava (OpenAI-compatible endpoint)' }
function compatibleGroup() {
  const saved = compatibleBaseUrl !== null
  return {
    group: 'compatible', label: 'OpenAI-compatible endpoint', configured: saved,
    fields: [
      { name: 'base_url', label: 'Base URL', secret: false, optional: false, configured: saved, ...(saved ? { value: compatibleBaseUrl, last_four: null } : {}) },
      { name: 'api_key', label: 'API key', secret: true, optional: true, configured: saved, ...(saved ? { last_four: null, empty: true } : {}) },
    ],
    managed: saved ? [
      { name: 'models', expires_at: null, value: JSON.stringify([compatibleModel]) },
      ...(compatibleTested ? [{ name: 'probed', expires_at: null, value: JSON.stringify([compatibleModel]) }] : []),
    ] : [],
    checked_at: saved ? timestamp : null,
    check: saved ? { ok: true, message: 'The endpoint accepted this key; 1 models found; test one before using it' } : null,
  }
}
function apiUsage() {
  return { providers: ['anthropic', 'openai', 'openrouter', 'compatible'].map((group) => ({
    group, label: group, calls: group === 'compatible' && compatibleTested ? 1 : 0,
    input_tokens: group === 'compatible' && compatibleTested ? 640 : 0, output_tokens: group === 'compatible' && compatibleTested ? 80 : 0,
    cost_usd: null, monthly_token_limit: group === 'compatible' ? compatibleLimit : null,
  })) }
}

function json(response: ServerResponse, body: unknown, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
}

async function body(request: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of request as AsyncIterable<Buffer>) chunks.push(chunk)
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
}

function artifactResponse(request: IncomingMessage, response: ServerResponse) {
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '')
  if (!range) return response.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': media.length, 'Accept-Ranges': 'bytes' }).end(media)
  const start = Number(range[1])
  const end = Math.min(range[2] ? Number(range[2]) : media.length - 1, media.length - 1)
  if (start > end) return response.writeHead(416, { 'Content-Range': `bytes */${media.length}` }).end()
  const bytes = media.subarray(start, end + 1)
  return response.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Length': bytes.length,
    'Content-Range': `bytes ${start}-${end}/${media.length}`, 'Accept-Ranges': 'bytes' }).end(bytes)
}

// Custom layouts kept in memory, and the backend's sample stream frame (a copy of its SVG source) standing in for
// source frames and rendered previews.
type FixtureLayout = { id: string; name: string; spec: unknown; created_at: string; updated_at: string }
const savedLayouts: FixtureLayout[] = []
const uploadedFont = { id: 'custom-0123456789ab', name: 'Fixture Display', custom: true }
const uploadedFonts: typeof uploadedFont[] = []
const frameImage = readFileSync(new URL('./sample-frame.svg', import.meta.url))

async function layouts(method: string, path: string, request: IncomingMessage, response: ServerResponse) {
  if (path === '/v1/layouts/frame' || path === '/v1/layouts/preview') {
    if (path === '/v1/layouts/preview') await body(request)
    return response.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end(frameImage)
  }
  if (path === '/v1/layouts/fonts' && method === 'POST') {
    // Any upload stands for one font file the backend accepted.
    await new Promise((resolve) => { request.on('data', () => undefined); request.on('end', resolve) })
    uploadedFonts.splice(0, uploadedFonts.length, uploadedFont)
    return json(response, uploadedFont, 201)
  }
  if (path === '/v1/layouts/fonts') {
    return json(response, { default: 'archivo-black', fonts: [
      { id: 'archivo-black', name: 'Archivo Black' }, { id: 'anton', name: 'Anton' }, { id: 'bebas-neue', name: 'Bebas Neue' },
      ...uploadedFonts,
    ] })
  }
  if (path === `/v1/layouts/fonts/${uploadedFont.id}` && method === 'DELETE') {
    uploadedFonts.splice(0, uploadedFonts.length)
    return json(response, { id: uploadedFont.id, deleted: true })
  }
  // The fixture has no font files; the editor falls back to its default face.
  if (path.startsWith('/v1/layouts/fonts/')) return json(response, {}, 404)
  if (path === '/v1/layouts') {
    if (method === 'GET') return json(response, savedLayouts)
    const input = await body(request)
    const layout = { id: `11111111-1111-4111-8111-${String(savedLayouts.length + 1).padStart(12, '0')}`,
      name: input.name, spec: input.spec, created_at: timestamp, updated_at: timestamp }
    savedLayouts.push(layout)
    return json(response, layout, 201)
  }
  const index = savedLayouts.findIndex((layout) => path === `/v1/layouts/${layout.id}`)
  if (index < 0) return json(response, {}, 404)
  if (method === 'DELETE') {
    const [removed] = savedLayouts.splice(index, 1)
    return json(response, { id: removed.id, deleted: true })
  }
  if (method === 'POST') {
    const input = await body(request)
    savedLayouts[index] = { ...savedLayouts[index], name: input.name ?? savedLayouts[index].name, spec: input.spec ?? savedLayouts[index].spec }
  }
  return json(response, savedLayouts[index])
}

// YouTube publishing: one channel connects through a sign-in that returns straight to Night Studio's callback, and
// each read of a clip's uploads moves them one step on, standing in for the publisher process.
type FixtureProvider = 'youtube' | 'tiktok' | 'facebook' | 'instagram'
type FixtureChannel = { id: number; provider: FixtureProvider; channel_id: string; title: string; avatar_url: null; client_mode: 'clipfarm' | 'own'; state: string;
  paused_until: null; defaults: Record<string, unknown>; profile_ids: string[]; uploads_today: number; project_uploads_today: number; uploads_last_24h: number; connected_at: string
  sign_in_expires_at: string | null }
type FixturePublication = { id: number; run_id: string; revision_id: number; channel_id: number; metadata: Record<string, unknown>; state: string;
  size_bytes: number; bytes_sent: number; video_id: string | null; applied_privacy: string | null; private_locked: boolean;
  error_message: null; published_at: string | null; created_at: string; channel_title: string; scheduled_for: string | null
  channel_provider: FixtureProvider; public_url: string | null; artifact_id: string }
// What each platform can show a post as, as the backend's drafts say.
const fixtureVisibility: Record<FixtureProvider, string[]> = {
  youtube: ['private', 'unlisted', 'public'], tiktok: ['private', 'unlisted', 'public'], facebook: ['public'], instagram: ['public'],
}
const postLinks: Record<FixtureProvider, string | null> = {
  youtube: null, tiktok: null, facebook: 'https://www.facebook.com/reel/1', instagram: 'https://www.instagram.com/reel/fixture/',
}
const publishingChannels: FixtureChannel[] = []
const publications: FixturePublication[] = []
const publishSteps = ['queued', 'uploading', 'processing', 'published']
const clipRevisions: Record<string, () => number | null> = { 'sample-run': approvedRevision, 'fixture-still': () => stillDeleted ? null : 3 }
const credit = 'Clip from Fixture creator\'s stream: https://www.youtube.com/watch?v=iatsOnNoLiI'

function advance(publication: FixturePublication) {
  // A scheduled upload waits for its time, as the publisher does.
  if (publication.scheduled_for && new Date(publication.scheduled_for).getTime() > Date.now()) return publication
  const next = publishSteps[publishSteps.indexOf(publication.state) + 1]
  if (!next) return publication
  Object.assign(publication, next === 'uploading' ? { state: next, bytes_sent: publication.size_bytes / 2 }
    : next === 'published' ? publication.channel_provider === 'youtube'
      ? { state: next, bytes_sent: publication.size_bytes, video_id: 'abcdefghijk', applied_privacy: 'private', private_locked: true, published_at: timestamp }
      : { state: next, bytes_sent: publication.size_bytes, video_id: 'post-1', applied_privacy: 'public', public_url: postLinks[publication.channel_provider], published_at: timestamp }
      : { state: next })
  return publication
}

async function automations(method: string, path: string, request: IncomingMessage, response: ServerResponse) {
  const overview = () => ({ profiles: automatedProfiles, rules: automationRules })
  if (method === 'GET' && path === '/v1/automations') return json(response, overview())
  const profile = /^\/v1\/automations\/profiles\/([a-z-]+)$/.exec(path)
  if (method === 'POST' && profile) {
    if (profile[1] !== streamer.id) return json(response, { detail: 'Streamer not found' }, 404)
    const { enabled } = await body(request) as { enabled: boolean }
    automatedProfiles[profile[1]] = enabled
    watch = { ...watch, enabled }
    return json(response, overview())
  }
  if (method === 'POST' && path === '/v1/automations/rules/order') {
    const { rule_ids } = await body(request) as { rule_ids: string[] }
    automationRules = rule_ids.map((id, index) => ({ ...automationRules.find((rule) => rule.id === id)!, position: index + 1 }))
    return json(response, automationRules)
  }
  const existing = /^\/v1\/automations\/rules\/([a-z0-9-]+)$/.exec(path)
  if (method === 'DELETE' && existing) {
    automationRules = automationRules.filter((rule) => rule.id !== existing[1])
    return json(response, overview())
  }
  if (method === 'POST' && (path === '/v1/automations/rules' || existing)) {
    const input = await body(request) as Omit<FixtureRule, 'id' | 'position' | 'version' | 'updated_at'>
    if (!input.name?.trim()) return json(response, { detail: [{ msg: 'Name the rule' }] }, 422)
    const rule = { ...input,
      conditions: { ...ruleConditions, ...input.conditions }, actions: { ...ruleActions, ...input.actions }, updated_at: timestamp }
    if (existing) {
      const index = automationRules.findIndex((item) => item.id === existing[1])
      automationRules[index] = { ...automationRules[index], ...rule, version: automationRules[index].version + 1 }
      return json(response, automationRules[index])
    }
    const created = { ...rule, id: `rule-${nextRule++}`, position: automationRules.length + 1, version: 1 }
    automationRules.push(created)
    return json(response, created, 201)
  }
  return json(response, {}, 404)
}

async function publishing(method: string, path: string, request: IncomingMessage, response: ServerResponse) {
  const overview = () => ({ clients: { clipfarm: true, own: false }, platforms: { tiktok: true, meta: true }, daily_cap: 100,
    daily_caps: { youtube: 100, tiktok: 15, instagram: 50, facebook: 30 }, channel_caps: { youtube: 10 }, resets_at: timestamp, channels: publishingChannels, unconfirmed: [] })
  const clip = /^\/v1\/clips\/([a-z-]+)\/(publish-draft|publications)$/.exec(path)
  if (clip && clip[2] === 'publications') return json(response, publications.filter((item) => item.run_id === clip[1]).map(advance).toReversed())
  if (clip) {
    const approved = clipRevisions[clip[1]]?.()
    if (!approved) return json(response, { detail: 'Approve this clip before publishing it.' }, 409)
    return json(response, {
      run_id: clip[1], revision_id: approved, suggested_channel_id: null, attribution: credit,
      drafts: publishingChannels.map((channel) => ({ channel_id: channel.id, provider: channel.provider,
        visibility_options: fixtureVisibility[channel.provider], metadata: {
          title: clip[1] === 'fixture-still' ? 'Fixture still' : 'Fixture clip',
          description: `A clean landing after a long chase.\n\n#gtarp\n\n${credit}`,
          tags: channel.provider === 'youtube' ? ['gaming', 'Fixture creator', 'GTA RP'] : [],
          visibility: fixtureVisibility[channel.provider][0] } })),
      channel_ids_used: [...new Set(publications.filter((item) => item.run_id === clip[1] && item.state !== 'cancelled').map((item) => item.channel_id))],
    })
  }
  if (path === '/v1/publishing/channels') return json(response, overview())
  if (path === '/v1/publications/counts' && method === 'GET') {
    const counts: Record<string, number> = {}
    for (const item of publications) counts[item.state] = (counts[item.state] ?? 0) + 1
    return json(response, counts)
  }
  if (path === '/v1/publications' && method === 'GET') {
    const states = new URL(request.url ?? '', 'http://fixture').searchParams.getAll('state')
    return json(response, publications.filter((item) => !states.length || states.includes(item.state)).toReversed()
      .map((item) => ({ ...item, clip_title: item.run_id === 'fixture-still' ? 'Fixture still' : 'Fixture clip' })))
  }
  const signIn = /^\/v1\/publishing\/(youtube|tiktok|meta)\/(connect|callback)$/.exec(path)
  if (signIn && signIn[2] === 'connect' && method === 'POST') {
    const input = await body(request)
    return json(response, { url: `${input.redirect_uri}?code=fixture-code&state=fixture-state` })
  }
  if (signIn && method === 'POST') {
    const input = await body(request)
    if (input.code !== 'fixture-code' || input.state !== 'fixture-state') return json(response, { detail: 'This sign-in expired or was already used. Connect again.' }, 409)
    const make = (provider: FixtureProvider, channelId: string, title: string): FixtureChannel => ({
      id: publishingChannels.length + 1, provider, channel_id: channelId, title, avatar_url: null,
      client_mode: provider === 'youtube' ? 'clipfarm' : 'own', state: 'connected', paused_until: null,
      defaults: provider === 'youtube' ? { visibility: 'private', description_template: '{title}', tags: [] } : {}, profile_ids: [],
      uploads_today: 0, project_uploads_today: 0, uploads_last_24h: 0, connected_at: timestamp,
      // A Testing app's sign-in, with days to spare so no reminder banner crowds other tests.
      sign_in_expires_at: provider === 'facebook' || provider === 'instagram' ? null : new Date(Date.now() + 4.5 * 24 * 60 * 60 * 1000).toISOString() })
    const connected: FixtureChannel[] = []
    // One Meta sign-in brings a Page and the Instagram account linked to it.
    const wanted: [FixtureProvider, string, string][] = signIn[1] === 'youtube' ? [['youtube', 'UCfixture', 'Fixture Channel']]
      : signIn[1] === 'tiktok' ? [['tiktok', 'open-1', 'Fixture TikTok']]
        : [['facebook', 'page-1', 'Fixture Page'], ['instagram', 'ig-1', '@fixtureclips']]
    for (const [provider, channelId, title] of wanted) {
      const channel = make(provider, channelId, title)
      publishingChannels.push(channel)
      connected.push(channel)
    }
    return json(response, { channels: connected })
  }
  if (path === '/v1/publications' && method === 'POST') {
    const input = await body(request)
    const queued = []
    const refused = []
    for (const item of input.items) {
      if (publications.some((existing) => existing.run_id === item.run_id && existing.channel_id === item.channel_id)) {
        refused.push({ run_id: item.run_id, reason: 'This clip is already published or queued for that channel.' })
        continue
      }
      const channel = publishingChannels.find((each) => each.id === item.channel_id)
      const publication: FixturePublication = { id: publications.length + 1, run_id: item.run_id, revision_id: item.revision_id, channel_id: item.channel_id,
        metadata: item.metadata, state: 'queued', size_bytes: media.length, bytes_sent: 0,
        video_id: null, applied_privacy: null, private_locked: false, error_message: null, published_at: null, created_at: timestamp, channel_title: channel?.title ?? 'Channel',
        scheduled_for: item.publish_at ?? null, channel_provider: channel?.provider ?? 'youtube', public_url: null,
        artifact_id: item.run_id === 'fixture-still' ? stillArtifact : artifact }
      publications.push(publication)
      queued.push(publication)
    }
    if (input.items.length === 1 && refused.length) return json(response, { detail: refused[0].reason }, 409)
    return json(response, { queued, refused })
  }
  const scheduled = /^\/v1\/publications\/(\d+)\/schedule$/.exec(path)
  if (scheduled && method === 'POST') {
    const input = await body(request)
    const publication = publications.find((item) => item.id === Number(scheduled[1]))
    if (!publication) return json(response, {}, 404)
    publication.scheduled_for = input.publish_at ?? null
    return json(response, publication)
  }
  return json(response, {}, 404)
}

async function reads(path: string, request: IncomingMessage, response: ServerResponse) {
  switch (path) {
    case '/v1/clips':
    case '/v1/clips/gallery': {
      const galleryParams = new URL(request.url ?? '/', 'http://localhost').searchParams
      const q = galleryParams.get('q')?.toLowerCase() ?? ''
      const scanId = galleryParams.get('scan_id')
      const clips = [
        { ...run, run_id: runId, current_revision_id: revision, approved_revision_id: approvedRevision(), artifact_id: artifact, profile_id: streamer.id,
          decision: { title: 'Fixture clip', layout: 'react' }, technical: { duration_ms: 8000 } },
        ...(!stillDeleted && !stillArchived ? [{ ...run, run_id: 'fixture-still', current_revision_id: 3, approved_revision_id: 3, artifact_id: stillArtifact,
          decision: { title: 'Fixture still', layout: 'fill' }, published: publications.some((item) => item.run_id === 'fixture-still' && item.state === 'published'),
          published_on: [...new Set(publications.filter((item) => item.run_id === 'fixture-still' && item.state === 'published').map((item) => item.channel_provider))].sort() }] : []),
      ]
      return json(response, clips.filter(clip => clip.decision.title.toLowerCase().includes(q)
        && (!scanId || (scanId === 'recording-one' && clip.run_id === runId))))
    }
    case '/v1/archive': return json(response, stillArchived && !stillDeleted ? [{
      run_id: 'fixture-still', title: 'Fixture still', archived_at: timestamp, artifact_id: stillArtifact, size_bytes: 12582912,
    }] : [])
    case '/v1/clips/fixture-still': return stillDeleted ? json(response, {}, 404) : json(response, {
      state: 'succeeded', current_revision_id: 3, approved_revision_id: 3, reviews: [], archived_at: stillArchived ? timestamp : null,
      revisions: [{ id: 3, revision: 0, artifact_id: stillArtifact }],
    })
    case '/v1/clips/sample-run': return json(response, {
      state: 'succeeded', current_revision_id: revision, approved_revision_id: approvedRevision(), reviews,
      revisions: Array.from({ length: revision }, (_, index) => ({
        id: index + 1, revision: index, artifact_id: artifact, decision: { title: 'Fixture clip', disposition: 'keep' },
      })),
    })
    case '/v1/jobs/counts':
    case '/v1/jobs': {
      const jobs = [
      ...Object.entries(jobStates).map(([id, state]) => ({
        ...run, id, state, current_revision_id: null,
        source_metadata: id === 'fixture-running' ? {
          credit: null, origin: { scan_id: scan.id, candidate_id: 2 }, video_link: { url, start_ms: 30000, end_ms: 45000 },
        } : { ...run.source_metadata, origin: null },
      })), run,
      ]
      const states: Record<string, string> = {
        queued: 'active', running: 'active', waiting_quota: 'waiting', auth_required: 'waiting',
        blocked: 'waiting', failed: 'failed', expired: 'failed', succeeded: 'done', cancelled: 'done',
      }
      const groupOf = ({ state }: (typeof jobs)[number]) => states[state]
      if (path.endsWith('/counts')) {
        const counts: Record<string, number> = {}
        for (const job of jobs) {
          const group = groupOf(job)
          counts[group] = (counts[group] ?? 0) + 1
        }
        return json(response, counts)
      }
      const group = new URL(request.url ?? '/', 'http://localhost').searchParams.get('group')
      return json(response, group ? jobs.filter((job) => groupOf(job) === group) : jobs)
    }
    case '/v1/jobs/sample-run': return json(response, run)
    case '/v1/agent/status': return json(response, { state: accountState, reason: accountState === 'ready' ? null : 'usage_limit', active_invocations: 0, editorial_enabled: true })
    case '/v1/editorial/providers': return json(response, { providers: [editorialProvider('codex'), editorialProvider('claude')] })
    case '/v1/editorial/providers/codex/usage': return json(response, { credential_mode: credentialModes.codex, windows: [
      { window: 'primary', used_percent: 17, window_minutes: 300, resets_at: timestamp },
      { window: 'secondary', used_percent: 24, window_minutes: 10080, resets_at: null },
    ] })
    case '/v1/editorial/providers/claude/usage': return json(response, { credential_mode: credentialModes.claude, windows: [
      { window: 'claude-0', label: 'Current session', used_percent: 18, window_minutes: null, resets_at: timestamp },
      { window: 'claude-1', label: 'Weekly limit · Sonnet', used_percent: 32, window_minutes: null, resets_at: null },
    ] })
    case '/v1/events': return json(response, [
      { id: 3, run_id: null, kind: 'scan_finished', created_at: timestamp, data: { scan_id: 'recording-one', name: scan.name ?? scan.creator, state: 'partial', moments: 2 } },
      { id: 2, run_id: runId, kind: 'claimed', created_at: timestamp, data: { stage: 'prepare' } },
      { id: 1, run_id: runId, kind: 'completed', created_at: timestamp, data: { stage: 'render', next_stage: 'assess' } },
    ])
    case '/v1/scans': return json(response, createdScan ? [scan] : [])
    case '/v1/scans/library': {
      const params = new URL(request.url ?? '/', 'http://localhost').searchParams
      const q = params.get('q')?.toLowerCase() ?? ''
      const provider = params.get('provider')
      const state = params.get('state')
      const profile = params.get('profile_id')
      const matches = createdScan && (scan.name ?? scan.creator).toLowerCase().includes(q)
        && (!provider || provider === 'youtube') && (!state || scan.state === state)
        && (!profile || scan.profile_id === profile) && (params.get('unassigned') !== 'true' || !scan.profile_id)
      return json(response, matches ? [scan] : [])
    }
    case '/v1/scans/recording-one': {
      const waiting = picked && !servedWaiting
      servedWaiting ||= waiting
      const attachedRun = picked && !waiting ? { run_id: runId, run: { ...run } } : { run_id: null, run: null }
      return json(response, { ...scan, candidates: [
        { id: 1, start_ms: 1000, end_ms: 10000, anchor_ms: 4000, strength: 12.4, evidence: { summary: 'Audio change' }, preview_url: url,
          state: !picked ? 'available' : waiting ? 'requested' : 'queued', ...attachedRun },
        { id: 2, start_ms: 30000, end_ms: 45000, anchor_ms: 36000, strength: 8.1, evidence: { summary: 'Loud moment' }, preview_url: secondMomentUrl,
          state: 'available', run_id: null, run: null },
      ] })
    }
    case '/v1/watches': return json(response, extraWatch ? [watch, extraWatch] : [watch])
    case '/v1/streamers': return json(response, [{ ...streamer, channel_count: streamerChannels.length }, ...(addedStreamer ? [addedStreamer] : [])])
    case '/v1/streamers/streamer-added': return addedStreamer
      ? json(response, { ...addedStreamer, channels: [{ id: 'channel-added', provider: 'twitch', channel_id: addedStreamer.channel_id, url: `https://www.twitch.tv/${addedStreamer.channel_id}` }], watches: [], recordings: [] })
      : json(response, {}, 404)
    case '/v1/streamers/streamer-one': return json(response, {
      ...streamer,
      channel_count: streamerChannels.length,
      channels: streamerChannels,
      watches: [{ id: watch.id, provider: watch.provider, channel_id: watch.channel_id, enabled: watch.enabled, candidate_enabled: watch.candidate_enabled }],
      recordings: [{ id: scan.id, url: scan.url, name: scan.name, creator: scan.creator, state: scan.state, created_at: scan.created_at }],
    })
    case '/v1/settings': return json(response, { operational, environment: { ...environment, twitch_credentials_configured: twitchKeys !== null }, editorial_models: [...editorialModels, ...(anthropicKeyLastFour ? anthropicModels : []), ...(compatibleTested ? [compatibleModel] : [])] })
    case '/v1/secrets': return json(response, { key_state: twitchKeys ? 'ready' : 'uninitialized', key_message: 'Secrets key ready', groups: [twitchGroup(), anthropicGroup(), compatibleGroup(),
      appGroup('youtube', 'Your Google project', ['client_id', 'OAuth client ID'], ['client_secret', 'OAuth client secret']),
      appGroup('tiktok', 'Your TikTok app', ['client_key', 'Client key'], ['client_secret', 'Client secret']),
      appGroup('meta', 'Your Meta app', ['app_id', 'App ID'], ['app_secret', 'App secret'])] })
    case '/v1/editorial/api-usage': return json(response, apiUsage())
    case '/v1/storage': return json(response, {
      used_bytes: bulkCleared ? 536870912 : 1288490189,
      limit_bytes: 5368709120, available_bytes: bulkCleared ? 4831838208 : 4080218931,
    })
    case '/v1/storage/clips/clear': return json(response, {
      rendered_before: timestamp, selection: clearSelection, skipped_clips: 1,
      clips: bulkCleared ? 0 : new URL(request.url ?? '/', 'http://localhost').searchParams.has('rendered_from') ? 1 : 2,
    })
    case '/v1/analytics/overview': {
      const params = new URL(request.url ?? '/', 'http://localhost').searchParams
      const start = params.get('start')
      const counts = {
        scans: 1, recordings: 1, covered_ms: 3_600_000, planned_ms: 3_600_000,
        candidates: 2, picked: 1, queued: 1, rendered: 1, reviewed: 1, approved: 1, waiting: 0,
      }
      const timing = { samples: 1, median_ms: 1000, p90_ms: 1000 }
      return json(response, {
        current: counts, previous: counts, daily: [{ ...counts, date: start }],
        streamers: [{ ...counts, name: 'Fixture analytics streamer', profile_id: null }],
        scan_states: { ready: 1 }, gaps: [], stages: [{ stage: 'render', failed: 0, retried: 1 }],
        timings: { pick_to_queue: timing, first_render: timing, first_review: timing, scan_elapsed: timing },
      })
    }
    case '/v1/quality': return json(response, {
      scope: 'recording_scans', recordings: 4, candidates: 40, picked_candidates: 12, clips: 9, reviewed_clips: 6, approved_clips: 4,
      pick_rate: 0.3, approval_rate: 4 / 6, clips_per_recording: 2.25,
    })
    case '/v1/clips/sample-run/edits': return json(response, {
      current_revision_id: revision, can_edit: true, source_duration_ms: 30000, allowed_layouts: ['blur', 'fill', 'react'],
      current_decision: { start_ms: 2000, end_ms: 12000, title: 'Fixture clip', caption: 'Fixture caption', layout: 'react' },
      captions: [{ start_ms: 2000, end_ms: 2600, text: 'Chat' }, { start_ms: 2600, end_ms: 3400, text: 'watch this' }],
      webcam_box: { x: 0.6, y: 0.05, width: 0.3, height: 0.3 }, webcam_box_scope: 'recording',
      requests: editRequests.toReversed(),
    })
    case '/v1/events/stream': {
      response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
      response.write('retry: 1000\nid: 7\nevent: ready\ndata: {"cursor":7}\n\n')
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), streamHeartbeatMs)
      // Fixture state moves on its own (waiting picks, renders), so announce a change the way the backend does
      // for each committed event; the app then refreshes instead of waiting for its slow safety-net poll.
      let cursor = 7
      const changes = setInterval(() => response.write(`id: ${++cursor}\nevent: change\ndata: {"kind":"job_updated"}\n\n`), fixtureChangeMs)
      const rotate = setTimeout(() => response.end(), streamLifetimeMs)
      response.on('close', () => { clearInterval(heartbeat); clearInterval(changes); clearTimeout(rotate) })
      return
    }
    case '/v1/processes': return json(response, { processes: [], scanners_online: 1, workers_online: createdScan ? 0 : 1 })
    case '/v1/live/status': return json(response, {
      capacity: { recorder_slots: 1, node_slots: 1 }, capture_policy: { segment_seconds: 15 },
      observer: { active: true, updated_at: timestamp }, chat_capability: 'unavailable',
      sessions: [{ id: 'session-one', watch_id: 'watch-one', creator: watch.config.creator, epoch: 0,
        automation: automationRules[0] ? { rule_id: automationRules[0].id, version: automationRules[0].version, name: automationRules[0].name } : null,
        state: watch.enabled ? 'recording' : 'draining', capture: { segments: { count: 1, bytes: media.length, latest_ms: 15000 } },
        detector: { epoch: 0, through_ms: 14000, last_issue: null } }],
    })
    case `/v1/artifacts/${artifact}`: return artifactResponse(request, response)
    case `/v1/artifacts/${stillArtifact}`: return response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': still.length }).end(still)
    default: return json(response, {}, 404)
  }
}

function deletes(path: string, response: ServerResponse) {
  const channel = streamerChannels.findIndex((item) => path === `/v1/streamers/streamer-one/channels/${item.id}`)
  if (channel >= 0) {
    streamerChannels.splice(channel, 1)
    return json(response, streamer)
  }
  const removed = { deleted: true, reclaimed_bytes: 12582912, reclaimed_artifacts: 1, deferred_artifacts: 0 }
  switch (path) {
    case '/v1/clips/fixture-still':
      if (!stillArchived) return json(response, { detail: 'Move this clip to the archive before deleting it for good.' }, 409)
      stillDeleted = true
      return json(response, { ...removed, run_id: 'fixture-still' })
    case '/v1/jobs/fixture-failed': return json(response, { ...removed, run_id: 'fixture-failed', deferred_artifacts: 1 })
    case '/v1/secrets/twitch':
      twitchKeys = null
      return json(response, twitchGroup())
    default: return json(response, {}, 409)
  }
}

async function writes(path: string, request: IncomingMessage, response: ServerResponse) {
  const input = await body(request)
  switch (path) {
    case '/v1/imports': {
      const key = request.headers['idempotency-key']
      if (typeof key !== 'string' || (importKey && key !== importKey)) return json(response, {}, 409)
      importKey = key
      if (rejectImport) {
        rejectImport = false
        return json(response, {}, 503)
      }
      return json(response, { id: runId }, 202)
    }
    case '/v1/clips/sample-run/edits': {
      if (!request.headers['idempotency-key'] || input.expected_revision_id !== revision) return json(response, {}, 409)
      const { expected_revision_id: base, ...changes } = input
      const record = { id: editRequests.length + 1, base_revision_id: base, changes, created_at: timestamp, revision, state: 'queued', attempts: 0, published_revision_id: null }
      editRequests.push(record)
      return json(response, record, 202)
    }
    case '/v1/clips/sample-run/reviews': {
      if (revisionConflict) {
        revisionConflict = false
        revision = 2
        return json(response, {}, 409)
      }
      if (input.expected_revision_id !== revision) return json(response, {}, 409)
      const record = { id: reviews.length + 1, revision_id: revision, action: input.action, created_at: timestamp }
      reviews.push(record)
      return json(response, record)
    }
    case '/v1/archive': {
      const ids: string[] = input.run_ids ?? []
      if (ids.includes('fixture-still') && !stillDeleted) stillArchived = true
      return json(response, { archived: ids.filter((id) => id === 'fixture-still') })
    }
    case '/v1/archive/restore': {
      const ids: string[] = input.run_ids ?? []
      if (ids.includes('fixture-still')) stillArchived = false
      return json(response, { restored: ids.filter((id) => id === 'fixture-still') })
    }
    case '/v1/archive/rejected': return json(response, { archived: [] })
    case '/v1/operations/resume-account':
      accountState = 'ready'
      return json(response, { state: accountState })
    case '/v1/jobs/fixture-running/cancel':
      jobStates['fixture-running'] = 'cancelled'
      return json(response, { id: 'fixture-running' })
    case '/v1/jobs/fixture-failed/retry':
      jobStates['fixture-failed'] = 'queued'
      return json(response, { id: 'fixture-failed' })
    case '/v1/settings':
      if (typeof input.manual_max_clips === 'number' && input.manual_max_clips > 200) return json(response, {}, 422)
      operational = { ...operational, ...input }
      if (input.default_model) operational.editorial_runtime = editorialModels.some(model => model.id === input.default_model)
        ? claudeRuntime : environment.editorial_runtime
      return json(response, { operational, environment, editorial_models: editorialModels })
    case '/v1/editorial/providers/codex/check': return json(response, editorialProvider('codex'))
    case '/v1/secrets/twitch': {
      const values = input.values ?? {}
      const secret = values.client_secret ?? (twitchKeys ? 'kept-secret' : '')
      if (secret === 'wrong-secret') return json(response, { detail: 'Twitch refused this client ID and secret.' }, 409)
      const clientId = values.client_id ?? twitchKeys?.client_id
      if (!clientId || !secret) return json(response, { detail: 'Twitch client secret is required.' }, 409)
      twitchKeys = { client_id: clientId, last_four: values.client_secret ? values.client_secret.slice(-4) : twitchKeys?.last_four ?? '' }
      return json(response, twitchGroup())
    }
    case '/v1/secrets/twitch/check': return json(response, twitchGroup())
    case '/v1/secrets/compatible':
      compatibleBaseUrl = input.values?.base_url ?? compatibleBaseUrl
      return json(response, compatibleGroup())
    case '/v1/editorial/probe':
      if (input.model !== compatibleModel.id) return json(response, { detail: 'This model is not listed for a saved, checked key.' }, 404)
      compatibleTested = true
      return json(response, { ok: true, model: input.model, message: 'Returned a valid editorial decision (keep)', usage: { input_tokens: 640, output_tokens: 80 } })
    case '/v1/editorial/api-usage/compatible/limit':
      compatibleLimit = input.monthly_tokens ?? null
      return json(response, apiUsage())
    case '/v1/secrets/anthropic': {
      const key = input.values?.api_key ?? ''
      if (!key.startsWith('sk-ant-')) return json(response, { detail: 'Anthropic refused this API key.' }, 409)
      anthropicKeyLastFour = key.slice(-4)
      return json(response, anthropicGroup())
    }
    case '/v1/storage/clips/clear':
      if (input.selection !== clearSelection || input.rendered_before !== timestamp) return json(response, {}, 409)
      bulkCleared = true
      return json(response, { deleted_clips: 2, skipped_clips: 1, reclaimed_bytes: 751619277, reclaimed_artifacts: 2, deferred_artifacts: 0 })
    case '/v1/editorial/providers/claude/check':
      claudeSignedIn = true
      return json(response, editorialProvider('claude'))
    case '/v1/editorial/providers/claude/profile':
      if (input.credential_mode !== 'shared' && input.credential_mode !== 'dedicated') return json(response, {}, 422)
      credentialModes.claude = input.credential_mode
      return json(response, editorialProvider('claude'))
    case '/v1/scans':
      if (!request.headers['idempotency-key']) return json(response, {}, 422)
      createdScan = true
      scan.name = input.name ?? null
      scan.model = input.model
      return json(response, { id: scan.id }, 202)
    case '/v1/scans/recording-one/rescan':
      if (input.mode !== 'auto') return json(response, {}, 422)
      if (typeof input.model === 'string') scan.model = input.model
      return json(response, { id: scan.id }, 202)
    case '/v1/scans/recording-one/name':
      if (typeof input.name === 'string' && input.name.length > 120) return json(response, {}, 422)
      scan.name = input.name ?? null
      return json(response, { ...scan })
    case '/v1/scans/recording-one/webcam':
      if (input.box && (input.box.width < 0.03 || input.box.height < 0.03)) return json(response, {}, 422)
      scan.webcam_box = input.box ?? null
      scan.webcam_box_origin = input.box ? 'owner' : null
      return json(response, { ...scan })
    case '/v1/scans/recording-one/layout':
      scan.clip_layout = input.layout
      return json(response, { id: scan.id, clip_layout: scan.clip_layout })
    case '/v1/scans/recording-one/streamer':
      scan.profile_id = typeof input.profile_id === 'string' ? input.profile_id : null
      return json(response, { ...scan })
    case '/v1/scans/recording-one/picks':
      if (!input.candidate_ids.includes(1) || !input.candidate_ids.includes(2)) return json(response, {}, 422)
      picked = true
      return json(response, { results: [{ candidate_id: 1, status: 'waiting' }, { candidate_id: 2, status: 'failed' }] })
    case '/v1/watches/watch-one/state':
      if (input.scope === 'capture') watch = { ...watch, enabled: input.enabled, config: { ...watch.config, enabled: input.enabled } }
      else if (input.scope === 'candidates') watch = { ...watch, candidate_enabled: input.enabled, config: { ...watch.config, candidate_enabled: input.enabled } }
      else return json(response, {}, 422)
      return json(response, watch)
    case '/v1/streamers': {
      if (typeof input.url !== 'string') return json(response, {}, 422)
      const login = new URL(input.url).pathname.slice(1)
      if (login === 'fixture' || addedStreamer?.channel_id === login) return json(response, { detail: 'This channel already belongs to Fixture creator' }, 409)
      addedStreamer = {
        ...streamer, id: 'streamer-added', name: typeof input.name === 'string' && input.name ? input.name : login,
        provider: 'twitch', channel_id: login, notes: null, avatar_url: null, recording_count: 0, clip_count: 0, watch_count: 0, channel_count: 1,
      }
      return json(response, addedStreamer, 201)
    }
    case '/v1/streamers/streamer-one':
      if (typeof input.name === 'string') streamer.name = input.name
      if ('notes' in input) streamer.notes = input.notes ? String(input.notes) : null
      return json(response, streamer)
    case '/v1/streamers/streamer-one/channels': {
      if (typeof input.url !== 'string') return json(response, {}, 422)
      const url = new URL(input.url)
      const provider = url.hostname.endsWith('twitch.tv') ? 'twitch' : 'youtube'
      const entry = { id: `channel-${nextChannel++}`, provider, channel_id: url.pathname.slice(1), url: url.href }
      const replaced = streamerChannels.findIndex((channel) => channel.id === input.replace_id)
      if (replaced === -1) streamerChannels.push(entry)
      else streamerChannels.splice(replaced, 1, entry)
      return json(response, streamer)
    }
    case '/v1/streamers/streamer-one/avatar':
      streamer.avatar_url = typeof input.avatar === 'string' ? input.avatar : null
      streamer.has_custom_avatar = streamer.avatar_url !== null
      return json(response, streamer)
    case '/v1/watches':
      if (input.channel_id === watch.channel_id) watch = { ...watch, config: input }
      else extraWatch = { ...watch, id: 'watch-two', channel_id: input.channel_id, config: input, enabled: input.enabled, candidate_enabled: input.candidate_enabled }
      return json(response, extraWatch ?? watch, 201)
    default: return json(response, {}, 404)
  }
}

const backend = createServer((request, response) => {
  if (request.url === '/health/ready') return json(response, { status: 'ready' })
  if (request.headers.authorization !== `Bearer ${token}`) {
    json(response, {}, 401)
    return
  }
  const path = (request.url ?? '/').split('?')[0]
  if (path.startsWith('/v1/layouts')) {
    void layouts(request.method ?? 'GET', path, request, response).catch(() => json(response, {}, 500))
    return
  }
  if (path.startsWith('/v1/automations')) {
    void automations(request.method ?? 'GET', path, request, response).catch(() => json(response, {}, 500))
    return
  }
  if (path.startsWith('/v1/publishing') || path.startsWith('/v1/publications') || /\/(?:publish-draft|publications)$/.test(path)) {
    void publishing(request.method ?? 'GET', path, request, response).catch(() => json(response, {}, 500))
    return
  }
  if (request.method === 'DELETE') return deletes(path, response)
  const handler = request.method === 'POST' ? writes : reads
  void Promise.resolve(handler(path, request, response)).catch(() => json(response, {}, 500))
})
backend.listen(0, localHost, () => {
  const upstream = `http://${localHost}:${(backend.address() as AddressInfo).port}`
  nightStudioServer({ port, token, upstream, code: signInCode }).listen(port, localHost)
})
