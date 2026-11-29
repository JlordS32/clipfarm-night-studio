import { expect, test, type BrowserContextOptions } from '@playwright/test'

// The sign-in code is single-use, so later tests reuse the first test's signed-in session.
test.describe.configure({ mode: 'serial' })
let ownerSession: BrowserContextOptions['storageState']

test('owner finds moments in a recording, picks them and reviews the resulting clip', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  expect((await request.get('/v1/clips')).status()).toBe(401)
  const galleryPath = '**/v1/clips/gallery**'
  const artifactPath = `**/v1/artifacts/${'b'.repeat(64)}`
  const { promise: waitForGallery, resolve: releaseGallery } = Promise.withResolvers<void>()
  const { promise: waitForPreview, resolve: releasePreview } = Promise.withResolvers<void>()
  await page.route(galleryPath, async route => {
    await waitForGallery
    await route.continue()
  })
  await page.route(artifactPath, async route => {
    await waitForPreview
    await route.continue()
  })
  await page.goto('/gallery?sort=oldest&group=streamer')
  await expect(page.getByRole('heading', { name: 'ClipFarm Night Studio' })).toBeVisible()
  await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/gallery\?sort=oldest&group=streamer$/)
  try {
    const loading = page.getByRole('status').filter({ hasText: 'Loading clips…' })
    await expect(loading.locator('.clip-frame')).toHaveCount(6)
    await expect(loading.getByRole('link')).toHaveCount(0)
    const poster = loading.locator('.clip-frame .skeleton').first()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect.poll(() => poster.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('skeleton-shimmer')
    const start = await poster.evaluate(element => getComputedStyle(element, '::after').transform)
    await expect.poll(() => poster.evaluate(element => getComputedStyle(element, '::after').transform)).not.toBe(start)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => poster.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('none')
    await page.emulateMedia({ reducedMotion: null })
  } finally {
    releaseGallery()
  }
  const galleryLinks = page.getByRole('list', { name: /^Clips for / }).getByRole('link')
  const preview = galleryLinks.filter({ hasText: 'Fixture clip' })
  const previewSkeleton = preview.locator('.clip-frame .skeleton')
  const previewVideo = preview.locator('video')
  try {
    await expect(galleryLinks).toHaveCount(2)
    await expect(previewSkeleton).toBeVisible()
    await previewVideo.dispatchEvent('loadedmetadata')
    await expect(previewSkeleton).toBeVisible()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect.poll(() => previewSkeleton.evaluate(element => getComputedStyle(element, '::after').animationName)).toBe('skeleton-shimmer')
    await page.emulateMedia({ reducedMotion: null })
  } finally {
    releasePreview()
  }
  await expect(previewSkeleton).toHaveCount(0)
  await expect.poll(() => previewVideo.evaluate(video => (video as HTMLVideoElement).readyState))
    .toBeGreaterThanOrEqual(2)
  await page.unroute(galleryPath)
  await page.unroute(artifactPath)

  const navigation = page.getByRole('navigation', { name: 'Workspace' })
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  const destinations = ['Dashboard', 'Find moments', 'Recordings', 'Gallery', 'Streamers', 'Automations', 'Review', 'Clip jobs', 'Activity', 'Publishing', 'Archive', 'Settings']
  await expect(navigation.getByRole('link')).toHaveCount(destinations.length)
  for (const [index, label] of destinations.entries()) await expect(navigation.getByRole('link').nth(index)).toHaveAccessibleName(label)
  await expect(navigation.getByRole('link', { name: 'Review', exact: true })).toHaveAccessibleDescription('1 clip to review')
  await expect(navigation.getByRole('link', { name: 'Clip jobs', exact: true })).toHaveAccessibleDescription('2 active or retryable clip jobs')
  await expect(page.getByRole('heading', { name: 'Find moments' })).toBeVisible()
  await navigation.getByRole('link', { name: 'Gallery', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Gallery' })).toBeVisible()
  const posters = page.getByRole('list', { name: /Clips rendered in/ })
  await expect(posters.getByRole('link')).toHaveCount(2)
  await page.getByRole('button', { name: 'Compact previews' }).click()
  await expect(page.getByRole('button', { name: 'Compact previews' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('searchbox', { name: 'Search clip titles' }).fill('Fixture clip')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(posters.getByRole('link')).toHaveCount(1)
  await posters.getByRole('link', { name: /Fixture clip/ }).click()
  await expect(page.getByRole('heading', { name: 'Clip review' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to Gallery' }).click()
  await expect(page.getByRole('searchbox', { name: 'Search clip titles' })).toHaveValue('Fixture clip')
  await expect(page.getByRole('button', { name: 'Compact previews' })).toHaveAttribute('aria-pressed', 'true')
  const groupBy = page.getByRole('combobox', { name: 'Group clips by' })
  await groupBy.click()
  await page.getByRole('option', { name: 'Streamer', exact: true }).click()
  await expect(page.getByRole('list', { name: /^Clips for / }).getByRole('link')).toHaveCount(1)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('heading', { name: 'Unassigned streamer' })).toBeVisible()
  await groupBy.click()
  await page.getByRole('option', { name: 'Review status' }).click()
  await expect(page.getByRole('heading', { name: 'Approved' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Needs review' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await navigation.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByRole('heading', { name: 'Scan-to-approval funnel' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Fixture analytics streamer' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Platform' }).click()
  await page.getByRole('option', { name: 'Twitch' }).click()
  const through = page.getByRole('button', { name: 'Through' })
  const throughBefore = await through.textContent()
  await page.getByRole('button', { name: 'From' }).click()
  const calendar = page.getByRole('grid')
  const tabbableDay = calendar.locator('button[tabindex="0"]')
  await expect(tabbableDay).toHaveCount(1)
  await expect(tabbableDay).toBeFocused()
  const originalDay = await tabbableDay.getAttribute('aria-label')
  await page.keyboard.press('ArrowRight')
  await expect(tabbableDay).toBeFocused()
  await expect(tabbableDay).not.toHaveAttribute('aria-label', originalDay ?? '')
  await page.getByRole('button', { name: 'Previous month' }).click()
  await page.getByRole('grid').getByRole('button').filter({ hasText: /^1$/ }).first().click()
  await expect(page.getByRole('button', { name: 'Previous month' })).toHaveCount(0)
  await expect(through).toHaveText(throughBefore ?? '')
  const filteredAnalytics = page.waitForResponse((response) => response.url().includes('/v1/analytics/overview?')
    && new URL(response.url()).searchParams.get('provider') === 'twitch')
  await page.getByRole('button', { name: 'Apply filters' }).click()
  expect((await filteredAnalytics).status()).toBe(200)
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  await expect(page.getByText('No recordings yet.', { exact: false })).toBeVisible()
  await expect(page.getByText(/(is|are) paused\./)).toHaveCount(0)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(13, 13, 15)')
  await expect.poll(() => page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some(face => face.family.includes('DM Sans') && face.status === 'loaded')
  })).toBe(true)

  // An empty or unusable link is explained inside the card, on the field, instead of the browser's bubble.
  const emptyLink = page.getByLabel('Recording link')
  await page.getByRole('button', { name: 'Find moments' }).click()
  await expect(page.locator('#scan-link-error')).toHaveText('Paste a YouTube or Twitch recording link first')
  await expect(emptyLink).toBeFocused()
  await expect(emptyLink).toHaveAttribute('aria-invalid', 'true')
  await emptyLink.fill('https://example.com/video')
  await expect(page.locator('#scan-link-error')).toHaveCount(0)
  await page.getByRole('button', { name: 'Find moments' }).click()
  await expect(page.locator('#scan-link-error')).toHaveText('That link isn’t a public YouTube recording or Twitch VOD')
  await emptyLink.fill('https://youtu.be/iatsOnNoLiI')
  await expect(emptyLink).not.toHaveAttribute('aria-invalid', 'true')
  const model = page.getByRole('combobox', { name: 'Editorial model' })
  await expect(model).toHaveText('GPT-5.6 Sol')
  await model.click()
  await expect(page.getByRole('option', { name: /GPT-5.6 Sol/ })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('option', { name: 'GPT-5.2', exact: true }).click()
  await expect(model).toHaveText('GPT-5.2')
  await model.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await page.getByLabel('Name (optional)').fill('Day 3 heist')
  // Quality starts on the Settings default and can be changed for this one recording.
  const quality = page.getByRole('combobox', { name: 'Recording quality' })
  await expect(quality).toHaveText('1080p')
  await quality.click()
  await page.getByRole('option', { name: '1440p', exact: true }).click()
  const submittedScan = page.waitForRequest(request => request.method() === 'POST' &&
    new URL(request.url()).pathname === '/v1/scans')
  await page.getByRole('button', { name: 'Find moments' }).click()
  expect((await submittedScan).postDataJSON()).toMatchObject({ model: 'gpt-5.2', quality: 1440 })
  await expect(page).toHaveURL(/\/recordings\/recording-one$/)
  await expect(page.getByRole('heading', { name: 'Day 3 heist' })).toBeVisible()
  await page.getByRole('button', { name: 'Rename' }).click()
  await page.getByLabel('Recording name').fill('Rodeo night')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Rodeo night' })).toBeVisible()
  await expect(page.getByText('Fixture recording', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Draw webcam box' }).click()
  const drawing = page.getByRole('application', { name: 'Webcam box drawing area' })
  await expect(drawing).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Frame' })).toBeVisible()
  await drawing.evaluate(async element => {
    const dialog = element.closest('[data-slot="dialog-content"]')
    await Promise.allSettled(dialog?.getAnimations().map(animation => animation.finished) ?? [])
  })
  const webcamSelection = drawing.getByRole('group', { name: 'Webcam selection' })
  await drawing.press('Enter')
  await expect(webcamSelection).toBeVisible()
  const area = await drawing.boundingBox()
  if (!area) throw new Error('Drawing area has no size')
  await page.mouse.move(area.x + area.width * 0.05, area.y + area.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width * 0.3, area.y + area.height * 0.7, { steps: 4 })
  await page.mouse.up()
  const drawn = await webcamSelection.boundingBox()
  if (!drawn) throw new Error('Webcam selection has no size')
  await page.mouse.move(drawn.x + drawn.width / 2, drawn.y + drawn.height / 2)
  await page.mouse.down()
  await page.mouse.move(drawn.x + drawn.width / 2 + area.width * 0.15, drawn.y + drawn.height / 2 + area.height * 0.1, { steps: 4 })
  await page.mouse.up()
  const corner = await drawing.getByRole('button', { name: 'Resize bottom right' }).boundingBox()
  if (!corner) throw new Error('Webcam resize handle has no size')
  await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2)
  await page.mouse.down()
  await page.mouse.move(corner.x + corner.width / 2 + area.width * 0.08, corner.y + corner.height / 2 + area.height * 0.1, { steps: 4 })
  await page.mouse.up()
  const resized = await webcamSelection.boundingBox()
  if (!resized) throw new Error('Resized webcam selection has no size')
  await webcamSelection.press('ArrowRight')
  await expect.poll(async () => (await webcamSelection.boundingBox())?.x ?? 0).toBeGreaterThan(resized.x)
  const webcamSaved = page.waitForRequest(request => request.method() === 'POST'
    && new URL(request.url()).pathname === '/v1/scans/recording-one/webcam')
  await page.getByRole('button', { name: 'Save webcam box' }).click()
  const { box: adjustedBox } = (await webcamSaved).postDataJSON()
  const pointerTolerancePx = 3
  expect(Math.abs(adjustedBox.x - 0.21) * area.width).toBeLessThanOrEqual(pointerTolerancePx)
  expect(Math.abs(adjustedBox.y - 0.5) * area.height).toBeLessThanOrEqual(pointerTolerancePx)
  expect(Math.abs(adjustedBox.width - 0.33) * area.width).toBeLessThanOrEqual(pointerTolerancePx)
  expect(Math.abs(adjustedBox.height - 0.4) * area.height).toBeLessThanOrEqual(pointerTolerancePx)
  await expect(page.getByText('Set by you. Every clip of this recording uses it.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Adjust webcam box' })).toBeVisible()
  await expect(page.getByText('Partial coverage', { exact: false })).toBeVisible()
  const rescan = page.getByRole('button', { name: 'Rescan', exact: true })
  await expect(rescan).toHaveAttribute('data-variant', 'default')
  await rescan.click()
  const rescanDialog = page.getByRole('dialog', { name: 'Rescan recording' })
  const rescanModel = rescanDialog.getByRole('combobox', { name: 'Editorial model' })
  await expect(rescanModel).toHaveText('GPT-5.2')
  await rescanModel.click()
  await expect(page.getByRole('option', { name: /Claude/ })).toHaveCount(0)
  await page.getByRole('option', { name: 'GPT-5.6 Terra', exact: true }).click()
  const rescanned = page.waitForRequest(request => request.method() === 'POST'
    && new URL(request.url()).pathname === '/v1/scans/recording-one/rescan')
  await rescanDialog.getByRole('button', { name: 'Queue rescan' }).click()
  expect((await rescanned).postDataJSON()).toEqual({ mode: 'auto', model: 'gpt-5.6-terra' })
  await expect(page.getByText('Rescan queued. Picked moments and their clips are kept.')).toBeVisible()
  await expect(rescanDialog).toBeHidden()
  await expect(page.getByRole('alert').filter({ hasText: 'Clip making is paused.' })).toContainText('your requests wait', { timeout: 15_000 })
  await expect(page.getByText('Not scanned 00:01:00 to 00:01:30', { exact: false })).toBeVisible()
  await expect(page.getByText('+12.4 dB').first()).toBeVisible()
  const player = page.getByTestId('moment-player')
  await expect(player).toHaveAttribute('data-youtube', 'iatsOnNoLiI')
  await expect(player).toHaveAttribute('data-start', '1')
  await expect(player).toHaveAttribute('data-end', '10')
  const range = page.getByRole('button', { name: 'Preview range 00:00:30 to 00:00:45' })
  await expect(range).toBeVisible()
  await range.click()
  await expect(player).toHaveAttribute('data-start', '30')
  await expect(player).toHaveAttribute('data-end', '45')
  await expect(page.getByRole('button', { name: 'Play moment at 00:00:30' })).toHaveAttribute('aria-pressed', 'true')

  const recordingLayout = page.getByRole('combobox', { name: 'Recording clip layout' })
  await expect(recordingLayout).toHaveText('Use workspace default')
  await recordingLayout.click()
  await page.getByRole('option', { name: 'Facecam + title + gameplay', exact: true }).click()
  await expect(page.getByText('Recording layout saved')).toBeVisible()
  await page.reload()
  await expect(recordingLayout).toHaveText('Facecam + title + gameplay')
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByRole('button', { name: 'Create 2 clips' }).click()
  await expect(page.getByText('Could not queue this moment. Select it again.')).toBeVisible()
  await expect(page.getByText('Waiting for queue capacity')).toBeVisible()
  await expect(page.getByText('Clip ready', { exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByLabel('Recording figures')).toContainText('Picked1')
  await expect(page.getByLabel('Recording figures')).toContainText('Clips ready1')
  await expect(page.getByRole('region', { name: /Clips from this recording/ }).getByRole('link', { name: 'Fixture clip', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: /Clips from this recording/ }).getByRole('button', { name: /^Moment \d/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await page.getByRole('link', { name: 'Watch and review' }).click()
  await expect(page).toHaveURL(/\/clips\/sample-run$/)
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return video && video.readyState >= HTMLMediaElement.HAVE_METADATA
  })
  // The player can reload once more as the clip's details arrive, which resets the time; seek until it holds.
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    if (!video) return false
    if (!video.seeking && video.currentTime < 2.9) video.currentTime = 3
    return !video.seeking && video.readyState >= 2 && video.currentTime >= 2.9
  })
  const approve = page.getByRole('button', { name: 'Approve', exact: true })
  await approve.click()
  await expect(page.getByText("You're viewing an older revision.")).toBeVisible()
  await expect(approve).toBeDisabled()
  await page.getByRole('button', { name: 'Open current revision' }).click()
  await page.getByRole('button', { name: 'Request changes' }).click()
  const edit = page.getByRole('dialog', { name: 'Request changes' })
  await expect(edit.getByRole('slider', { name: 'Clip start' })).toHaveAttribute('aria-valuenow', '2000')
  await expect(edit.getByTestId('source-preview')).toHaveAttribute('data-source', /\/v1\/artifacts\//)
  await edit.getByRole('slider', { name: 'Clip end' }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(edit.getByRole('slider', { name: 'Clip end' })).toHaveAttribute('aria-valuenow', '11900')
  await expect(edit.getByRole('textbox', { name: 'Title' })).toHaveValue('Fixture clip')
  await edit.getByRole('textbox', { name: 'Title' }).fill('Kai gets carried off mid-game')
  const edited = page.waitForRequest((request) => request.url().endsWith('/v1/clips/sample-run/edits') && request.method() === 'POST')
  await edit.getByLabel('Notes for this version').fill('Tighter start')
  // The streamer moved the camera for this clip, so it gets its own webcam box.
  await expect(edit).toContainText('Uses the recording’s webcam box.')
  await edit.getByRole('button', { name: 'Adjust for this clip' }).click()
  const clipBox = page.getByRole('dialog', { name: 'Webcam box for this clip' })
  await expect(clipBox.getByRole('button', { name: 'Use this box' })).toBeEnabled()
  await clipBox.getByRole('button', { name: 'Use this box' }).click()
  await expect(clipBox).toBeHidden()
  await expect(edit).toContainText('New box for this clip only.')
  await edit.getByRole('button', { name: 'Render new version' }).click()
  const sent = (await edited).postDataJSON()
  expect(sent.title).toBe('Kai gets carried off mid-game')
  expect(sent.webcam_box).toEqual({ x: 0.6, y: 0.05, width: 0.3, height: 0.3 })
  await expect(page.getByText('Rendering revision 3 with your changes').first()).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Review history' }).click()
  await expect(page.getByText('Request changes · Revision 2')).toBeVisible()

  const ranged = await page.context().request.get(`/v1/artifacts/${'b'.repeat(64)}`, { headers: { Range: 'bytes=0-1023' } })
  expect(ranged.status()).toBe(206)
  expect(ranged.headers()['content-range']).toMatch(/^bytes /)

  await page.getByRole('link', { name: 'Back to recording' }).click()
  await expect(page).toHaveURL(/\/recordings\/recording-one$/)
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  await expect(page.getByRole('combobox', { name: 'Editorial model' })).toHaveText('GPT-5.6 Sol')
  await expect(page.getByRole('region', { name: 'Recent recordings' }).getByRole('link', { name: /Rodeo night/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recent clips' }).getByText('Fixture clip', { exact: false }).first()).toBeVisible()
  const activity = page.getByRole('region', { name: 'Activity' })
  await expect(activity.getByRole('link', { name: 'Partly scanned Rodeo night: 2 moments' })).toHaveAttribute('href', '/recordings/recording-one')
  await expect(activity.getByRole('link', { name: 'Clip rendered' })).toBeVisible()
  await expect(activity.getByText('Claimed', { exact: true })).toHaveCount(0)

  await page.route('https://i.ytimg.com/vi/*/mqdefault.jpg', route => route.fulfill({ path: 'tests/fixture.jpg' }))
  await navigation.getByRole('link', { name: 'Recordings' }).click()
  await expect(page.getByRole('heading', { name: 'Recordings' })).toBeVisible()
  // A new recording starts from a dialog over the library, with the same form as Find moments.
  await page.getByRole('button', { name: 'New recording' }).click()
  const newRecording = page.getByRole('dialog', { name: 'New recording' })
  await expect(newRecording.getByLabel('Recording link')).toBeFocused()
  await newRecording.getByRole('button', { name: 'Find moments' }).click()
  await expect(newRecording.locator('#scan-link-error')).toHaveText('Paste a YouTube or Twitch recording link first')
  await page.keyboard.press('Escape')
  await expect(newRecording).toHaveCount(0)
  await expect(page).toHaveURL(/\/recordings/)
  const recording = page.getByRole('list', { name: 'Scanned recordings' })
  const recordingLink = recording.getByRole('link', { name: /^Rodeo night/ })
  await expect(recordingLink).toHaveAttribute('href', '/recordings/recording-one')
  await expect(recordingLink.locator('img')).toHaveAttribute('src', 'https://i.ytimg.com/vi/iatsOnNoLiI/mqdefault.jpg')
  await expect(recordingLink).toContainText('00:02:00')
  await expect(recording.getByRole('link', { name: 'Original video for Rodeo night' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=iatsOnNoLiI')
  await expect(recording.getByRole('link', { name: 'Fixture creator' })).toHaveAttribute('href', '/streamers/streamer-one')
  await page.getByRole('combobox', { name: 'Filter by platform' }).click()
  await page.getByRole('option', { name: 'Twitch' }).click()
  await expect(page.getByText('No recordings match these filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Show all recordings' }).click()
  await expect(recordingLink).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search recordings' }).fill('Rodeo')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).toHaveURL(/q=Rodeo/)
  await expect(recordingLink).toBeVisible()
  await recordingLink.click()
  await page.getByRole('link', { name: 'Back to recordings' }).click()
  await expect(page.getByRole('searchbox', { name: 'Search recordings' })).toHaveValue('Rodeo')
  // The streamer filter is found by typing, so it scales to many streamers.
  await page.getByRole('combobox', { name: 'Filter by streamer' }).click()
  await page.getByRole('combobox', { name: 'Find a streamer for filter by streamer' }).fill('fixt')
  await expect(page.getByRole('option')).toHaveCount(1)
  await page.getByRole('option', { name: /Fixture creator/ }).click()
  await expect(page).toHaveURL(/profile_id=streamer-one/)
  await expect(page.getByRole('combobox', { name: 'Filter by streamer' })).toHaveText(/Fixture creator/)
  await expect(recordingLink).toBeVisible()

  await navigation.getByRole('link', { name: 'Streamers' }).click()
  await expect(page.getByRole('heading', { name: 'Streamers' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Fixture creator/ })).toHaveAttribute('href', '/streamers/streamer-one')

  await navigation.getByRole('link', { name: 'Review' }).click()
  await expect(page.getByRole('heading', { name: 'Review' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^To review/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /^Approved/ }).click()
  // On a phone a clip opens on its own page; an approved clip shows its decision instead of the buttons.
  await page.getByRole('button', { name: /Fixture still/ }).click()
  await expect(page).toHaveURL(/\/clips\/fixture-still$/)
  await expect(page.getByRole('button', { name: 'Change decision' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
  await page.goBack()
  await page.getByRole('searchbox', { name: 'Find a clip' }).fill('missing clip')
  await expect(page.getByText('No clips match your search.')).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440)

  await expect(navigation.getByRole('group', { name: 'Library' }).getByRole('link', { name: 'Recordings' })).toBeVisible()
  await expect(navigation.getByRole('group', { name: 'Production' }).getByRole('link', { name: 'Review', exact: true })).toBeVisible()
  await expect(navigation.getByRole('group', { name: 'Recent recordings' }).getByRole('link', { name: 'Rodeo night' })).toBeVisible()
  await expect(navigation.getByRole('link').last()).toHaveAccessibleName('Settings')
  await expect(page.getByText('Local workspace', { exact: true })).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+k')
  const workspaceSearch = page.getByRole('dialog', { name: 'Search workspace' })
  const searchInput = workspaceSearch.getByRole('combobox')
  await expect(searchInput).toBeFocused()
  await searchInput.fill('Rodeo')
  await expect(workspaceSearch.getByRole('option', { name: /Rodeo night/ })).toBeVisible()
  await searchInput.fill('Settings')
  await expect(workspaceSearch.getByRole('option', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(workspaceSearch).not.toBeVisible()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page).toHaveURL(/\/settings\/general$/)
  const settingsSidebar = page.getByRole('navigation', { name: 'Settings sections' })
  await expect(settingsSidebar).toHaveCSS('position', 'sticky')
  await expect(page.getByRole('heading', { name: 'Editorial', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Find moments', exact: true })).toBeVisible()
  await settingsSidebar.getByRole('link', { name: 'Clips' }).click()
  await expect(page).toHaveURL(/\/settings\/clips$/)
  await expect(page.getByRole('heading', { name: 'Clip layout', exact: true })).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Worker limits', exact: true })).toBeVisible()
  const defaultLayout = page.getByRole('combobox', { name: 'Default clip layout' })
  await expect(defaultLayout).toHaveText('Let the editor choose')
  await defaultLayout.click()
  await page.getByRole('option', { name: 'Gameplay crop', exact: true }).click()
  await expect(page.getByText('Saved: Default clip layout')).toBeVisible()
  await page.goto('/settings#clip-layout')
  await expect(page).toHaveURL(/\/settings\/clips$/)
  await expect(defaultLayout).toHaveText('Gameplay crop')
  await expect(page.getByRole('spinbutton', { name: 'Rendering at once' })).toBeVisible()
  await page.goto('/settings/clip-production/worker-limits/')
  await expect(page).toHaveURL(/\/settings\/clips$/)
  await settingsSidebar.getByRole('link', { name: 'System' }).click()
  await expect(page.getByText('127.0.0.1:5432/clipfarm')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Worker limits', exact: true })).toBeVisible()
  await expect(settingsSidebar.getByRole('link', { name: 'Clips' })).toHaveAttribute('aria-current', 'page')
  await settingsSidebar.getByRole('link', { name: 'General' }).click()
  const moments = page.getByLabel('Moments kept per recording')
  await moments.fill('0')
  await moments.blur()
  await expect(page.getByRole('alert').filter({ hasText: 'Use 1 to 200.' })).toBeVisible()
  await moments.fill('35')
  await settingsSidebar.getByRole('link', { name: 'Clips' }).click()
  await settingsSidebar.getByRole('link', { name: 'General' }).click()
  await expect(page.getByText('Saved: Moments kept per recording')).toBeVisible()
  await page.getByRole('combobox', { name: 'Default model' }).click()
  await page.getByRole('option', { name: 'GPT-5.5', exact: true }).click()
  await expect(page.getByText('Saved: Default model')).toBeVisible()
  // Live watching is off until the owner switches it on.
  const liveSwitch = page.getByRole('switch', { name: 'Watch live streams' })
  await expect(liveSwitch).not.toBeChecked()
  await liveSwitch.click()
  await expect(page.getByText('Saved: Live watching')).toBeVisible()
  await expect(liveSwitch).toBeChecked()
  await page.getByRole('combobox', { name: 'Recording quality' }).click()
  await page.getByRole('option', { name: '4K', exact: true }).click()
  await expect(page.getByText('Saved: Recording quality')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('combobox', { name: 'Recording quality' })).toHaveText('4K')
  await expect(page.getByRole('combobox', { name: 'Default model' })).toHaveText('GPT-5.5')
  await expect(moments).toHaveValue('35')

  // Returning to the saved value while a different save is pending must overwrite that pending value.
  const firstSave = page.waitForRequest(request => request.method() === 'POST' &&
    new URL(request.url()).pathname === '/v1/settings' && request.postDataJSON().manual_max_clips === 37)
  const { promise: holdSave, resolve: releaseSave } = Promise.withResolvers<void>()
  await page.route('**/v1/settings', async (route) => {
    const request = route.request()
    if (request.method() === 'POST' && request.postDataJSON().manual_max_clips === 37) await holdSave
    await route.continue()
  })
  try {
    await moments.fill('37')
    await firstSave
    const restored = page.waitForResponse(response => response.ok() && response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/v1/settings' && response.request().postDataJSON().manual_max_clips === 35)
    await moments.fill('35')
    await settingsSidebar.getByRole('link', { name: 'Clips' }).click()
    releaseSave()
    await restored
  } finally {
    releaseSave()
    await page.unroute('**/v1/settings')
  }
  await page.evaluate(() => localStorage.setItem('clipfarm.model', 'gpt-5.2'))
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  await expect(page.getByRole('combobox', { name: 'Editorial model' })).toHaveText('GPT-5.5')

  ownerSession = await page.context().storageState()
  const crossOrigin = await page.context().request.post('/v1/scans/recording-one/picks', {
    headers: { Origin: 'https://other.example' }, data: { candidate_ids: [1] },
  })
  expect(crossOrigin.status()).toBe(403)
})

test('owner connects a YouTube channel and publishes an approved clip', async ({ browser, baseURL }) => {
  // Publishing to YouTube and Instagram and checking both overviews walks through many pages.
  test.setTimeout(120_000)
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    await page.goto('/settings/publishing')
    // Connected channels from every platform share one list; each platform has one row to connect it.
    const channels = page.getByRole('region', { name: 'Channels' })
    const youtubeRow = page.getByRole('group', { name: 'YouTube' })
    await expect(channels).toContainText('No channels yet')
    await expect(youtubeRow).toContainText('Ready · Uploads keep the visibility you choose.')
    await youtubeRow.getByRole('button', { name: 'Connect', exact: true }).click()
    const connect = page.getByRole('dialog', { name: 'Connect a YouTube channel' })
    await expect(connect).toContainText('You’re responsible for what you publish.')
    // The fixture's sign-in returns straight to the callback page, as Google would after consent.
    await connect.getByRole('button', { name: 'Continue to Google' }).click()
    await expect(page.getByText('Connected Fixture Channel')).toBeVisible()
    await expect(page).toHaveURL(/\/settings\/publishing$/)
    await expect(channels).toContainText('Fixture Channel')
    // Each YouTube channel shows its own 24-hour limit; the platform row shows the project's daily quota.
    await expect(page.getByRole('meter', { name: 'Last 24 hours' })).toHaveAttribute('aria-valuemax', '10')
    await expect(youtubeRow.getByRole('meter', { name: 'ClipFarm’s Google project today' })).toHaveAttribute('aria-valuemax', '100')
    await expect(youtubeRow).toContainText('Each channel: up to 10 uploads in any 24 hours')
    // ClipFarm's app is in testing, so the row says when the sign-in ends; close to the end a banner says so too.
    await expect(channels).toContainText('Sign-in ends in 5 days.')
    await page.route('**/v1/publishing/channels', async (route) => {
      const response = await route.fetch()
      const body = await response.json() as { channels: { sign_in_expires_at: string }[] }
      const soon = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString()
      await route.fulfill({ response, json: { ...body, channels: body.channels.map((item) => ({ ...item, sign_in_expires_at: soon })) } })
    })
    await page.reload()
    await expect(page.getByRole('status', { name: 'Fixture Channel sign-in' })).toContainText('sign-in ends in 2 days')
    await page.unroute('**/v1/publishing/channels')
    await page.reload()
    // Bringing your own project is explained step by step.
    // Its keys and the steps to make your own Google project open in the platform's row.
    await youtubeRow.getByRole('button', { name: 'Keys' }).click()
    await expect(page.getByRole('link', { name: /YouTube Data API v3/ })).toHaveAttribute('href', /youtube\.googleapis\.com/)
    await expect(youtubeRow).toContainText('Your Google project')

    await page.goto('/clips/fixture-still')
    await page.getByRole('button', { name: 'Publish to YouTube' }).click()
    const form = page.getByRole('dialog', { name: 'Publish to YouTube' })
    await expect(form.getByLabel('Title')).toHaveValue('Fixture still')
    await expect(form.getByLabel('Description')).toHaveValue(/Clip from Fixture creator's stream/)
    // Suggested tags can be removed, added to and restored.
    await form.getByRole('button', { name: 'Remove tag gaming' }).click()
    await form.getByLabel('Add a tag').fill('heist, chase')
    await form.getByLabel('Add a tag').press('Enter')
    await expect(form.getByRole('group', { name: 'Tags' })).toContainText('chase')
    await form.getByRole('button', { name: 'Use suggested tags' }).click()
    await expect(form.getByRole('button', { name: 'Remove tag gaming' })).toBeVisible()
    await form.getByRole('button', { name: 'Remove tag GTA RP' }).click()
    await form.getByLabel('Add a tag').fill('heist')
    await form.getByLabel('Add a tag').press('Enter')
    await form.getByLabel('Title').fill('Fixture <still>')
    await form.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(form.getByRole('alert')).toContainText('YouTube doesn’t allow < or >')
    await form.getByLabel('Title').fill('The heist goes wrong')
    // Scheduled for later, then sent straight away from the clip page.
    await form.getByRole('radio', { name: 'Schedule' }).click()
    await expect(form.getByRole('combobox', { name: 'Publish time' })).toBeVisible()
    await expect(form.getByText(/^Goes out .+ time\. Keep ClipFarm running until then\.$/)).toBeVisible()
    const queued = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/v1/publications')
    await form.getByRole('button', { name: 'Schedule', exact: true }).click()
    const sent = (await queued).postDataJSON().items[0]
    expect(sent.metadata.tags).toEqual(['gaming', 'Fixture creator', 'heist'])
    expect(new Date(sent.publish_at).getTime()).toBeGreaterThan(Date.now())
    await expect(page.getByText('Scheduled for Fixture Channel')).toBeVisible()
    // The row waits with the chosen time and no progress bar until it is sent.
    await expect(page.getByRole('progressbar')).toHaveCount(0)
    await page.getByRole('button', { name: 'Publish now' }).click()
    // Each refresh of the clip's uploads moves the fixture's upload one step on.
    await expect(page.getByText('Published, kept private by YouTube')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('link', { name: 'Open on YouTube' })).toHaveAttribute('href', 'https://youtube.com/shorts/abcdefghijk')

    // One Meta sign-in connects a Facebook Page and the Instagram account linked to it, each on its own limit.
    await page.goto('/settings/publishing')
    const meta = page.getByRole('group', { name: 'Instagram and Facebook' })
    await expect(meta).toContainText('Ready · Reels are always public.')
    await meta.getByRole('button', { name: 'Keys' }).click()
    await expect(meta).toContainText('/oauth/meta/callback')
    await expect(meta).toContainText('Your Meta app')
    await meta.getByRole('button', { name: 'Connect', exact: true }).click()
    const metaConnect = page.getByRole('dialog', { name: 'Connect Instagram and Facebook' })
    await metaConnect.getByRole('button', { name: 'Continue to Facebook' }).click()
    await expect(page.getByText('Connected 2 Meta channels')).toBeVisible()
    const allChannels = page.getByRole('region', { name: 'Channels' })
    await expect(allChannels).toContainText('Fixture Page')
    await expect(allChannels).toContainText('@fixtureclips')
    await expect(allChannels).toContainText('0 of 50 posts today.')
    await expect(page.getByRole('group', { name: 'Instagram and Facebook' })).toContainText('2 connected')
    await expect(page.getByRole('group', { name: 'TikTok' })).toContainText('Ready · Only me until TikTok audits your app.')

    // Instagram takes a caption, no title or tags, and is always public; posting there needs no second-channel check.
    await page.goto('/clips/fixture-still')
    await page.getByRole('button', { name: 'Publish to another channel' }).click()
    await page.getByRole('dialog').getByRole('combobox', { name: 'Channel' }).click()
    await page.getByRole('option', { name: /@fixtureclips/ }).click()
    const instagram = page.getByRole('dialog', { name: 'Publish to Instagram' })
    await expect(instagram.getByLabel('Caption')).toHaveValue(/Clip from Fixture creator's stream/)
    await expect(instagram.getByLabel('Title')).toHaveCount(0)
    await expect(instagram.getByRole('group', { name: 'Tags' })).toHaveCount(0)
    await expect(instagram).toContainText('Instagram posts are always public.')
    await expect(instagram.getByText('Also post it here', { exact: false })).toHaveCount(0)
    const posted = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/v1/publications')
    await instagram.getByRole('button', { name: 'Publish', exact: true }).click()
    const reel = (await posted).postDataJSON().items[0]
    expect(reel.metadata).toMatchObject({ visibility: 'public', tags: [] })
    await expect(page.getByText('Queued for @fixtureclips')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open on Instagram' })).toHaveAttribute('href', 'https://www.instagram.com/reel/fixture/', { timeout: 20_000 })

    // Every upload is listed in one place, and the gallery marks where each clip is published.
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Publishing' }).click()
    const uploads = page.getByRole('list', { name: 'Uploads' })
    await expect(uploads).toContainText('Fixture still')
    await expect(uploads).toContainText('@fixtureclips')
    await page.getByRole('button', { name: /^All/ }).click()
    await expect(uploads.getByRole('listitem').filter({ hasText: 'Fixture Channel' }).first()).toBeVisible()
    await page.goto('/gallery?group=none')
    const posters = page.getByRole('list', { name: 'Gallery clips' })
    await expect(posters.getByLabel('Published on Instagram, YouTube')).toBeVisible()
    await page.getByRole('combobox', { name: 'Filter by publishing' }).click()
    await page.getByRole('option', { name: 'Published', exact: true }).click()
    await expect(page).toHaveURL(/publication=published/)
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const bar = page.getByRole('toolbar', { name: 'Selected clips' })
    await bar.getByRole('button', { name: /^Select all/ }).click()
    await bar.getByRole('button', { name: 'Publish' }).click()
    const bulk = page.getByRole('dialog', { name: /^Publish \d clips$/ })
    await bulk.getByRole('button', { name: /^Publish \d clips$/ }).click()
    // The still is already on the channel, so it is skipped rather than uploaded twice.
    await expect(page.getByText(/skipped: not approved or already on that channel/)).toBeVisible()
  } finally {
    await context.close()
  }
})

test('owner sees and checks editorial accounts in Settings', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 390, height: 844 } })
  try {
    const page = await context.newPage()
    await page.goto('/settings/general')
    // The editor runs on one source at a time, and only the chosen account is shown.
    const runsOn = page.getByRole('radiogroup', { name: 'Editor runs on' })
    await expect(runsOn.getByRole('radio', { name: 'Codex' })).toHaveAttribute('aria-checked', 'true')
    const codexAccount = page.getByRole('region', { name: 'Codex account' })
    const claudeAccount = page.getByRole('region', { name: 'Claude Code account' })
    const codex = codexAccount.getByRole('listitem')
    const claude = claudeAccount.getByRole('listitem')
    await expect(claudeAccount).toHaveCount(0)
    await expect(codex).toContainText('Separate ClipFarm account')
    await expect(codex).toContainText('Default editor')
    await expect(codex.getByRole('status')).toContainText('Signed in to ChatGPT')
    const defaultModel = page.getByRole('combobox', { name: 'Default model' })
    await defaultModel.click()
    const options = page.getByRole('listbox')
    await expect(options.getByRole('option')).toHaveCount(6)
    await expect(options.getByRole('option', { name: 'GPT-5.5', exact: true })).toContainText('General-purpose editing')
    await expect(options.getByRole('option', { name: 'GPT-5.2', exact: true })).toContainText('Earlier model for cuts and captions')
    await page.keyboard.press('Escape')
    await codex.getByRole('button', { name: 'Usage' }).click()
    const usage = page.getByRole('dialog', { name: 'Codex usage' })
    const fiveHourLimit = usage.getByRole('progressbar', { name: '5-hour limit' })
    await expect(fiveHourLimit).toHaveAttribute('data-slot', 'progress')
    await expect(fiveHourLimit).toHaveAttribute('aria-valuenow', '17')
    await expect(usage.getByRole('progressbar', { name: '7-day limit' })).toHaveAttribute('aria-valuenow', '24')
    await page.keyboard.press('Escape')
    await expect(usage).not.toBeVisible()
    expect(await codexAccount.locator('img').evaluateAll(images => images.every(image =>
      image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0))).toBe(true)
    expect(await codexAccount.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)

    // Switching to a signed-out Claude Code keeps the Codex default until a Claude model exists.
    await runsOn.getByRole('radio', { name: 'Claude Code' }).click()
    await expect(codexAccount).toHaveCount(0)
    await expect(claude).toContainText('Shared terminal account')
    await expect(claude.getByRole('status')).toContainText('Signed out')
    await expect(claude.getByRole('button', { name: 'Usage' })).toHaveCount(0)
    await expect(page.getByText('Sign in below to choose a model.')).toBeVisible()
    await claude.getByText('Sign-in instructions', { exact: true }).click()
    await expect(claude.getByText('clipfarm editorial-auth claude login --profile shared')).toBeVisible()
    const checked = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/v1/editorial/providers/claude/check')
    await claude.getByRole('button', { name: 'Check status for Claude Code' }).click()
    expect((await checked).ok()).toBe(true)
    await expect(claude.getByRole('status')).toContainText('Signed in to Claude Pro')
    await defaultModel.click()
    await expect(options.getByRole('option')).toHaveCount(3)
    await expect(options.getByRole('option', { name: 'Claude Sonnet 5.5', exact: true })).toContainText('Balanced for everyday edits')
    await expect(options.getByRole('option', { name: 'Claude Opus 5.5', exact: true })).toContainText('For nuanced editorial calls')
    await expect(options.getByRole('option', { name: 'Claude Haiku 5.5', exact: true })).toContainText('Fast, for bulk picks')
    await page.getByRole('option', { name: 'Claude Sonnet 5.5', exact: true }).click()
    await expect(claude).toContainText('Default editor')
    await page.goto('/')
    const scanModel = page.getByRole('combobox', { name: 'Editorial model' })
    await expect(scanModel).toHaveText('Claude Sonnet 5.5')
    await scanModel.click()
    await page.getByRole('option', { name: 'Claude Haiku 5.5', exact: true }).click()
    await expect(scanModel).toHaveText('Claude Haiku 5.5')

    // The choice survives navigation; account switching and usage stay on the Claude Code row.
    await page.goto('/settings/general')
    await expect(runsOn.getByRole('radio', { name: 'Claude Code' })).toHaveAttribute('aria-checked', 'true')
    await claude.getByRole('button', { name: 'Switch account for Claude Code' }).click()
    const switchDialog = page.getByRole('dialog', { name: 'Switch Claude Code account' })
    await expect(switchDialog).toContainText('clipfarm editorial-auth claude login --profile dedicated')
    await switchDialog.getByRole('button', { name: 'Use separate account' }).click()
    await expect(switchDialog).not.toBeVisible()
    await expect(claude).toContainText('Separate ClipFarm account')
    const claudeQuota = page.waitForRequest(request => new URL(request.url()).pathname === '/v1/editorial/providers/claude/usage')
    await claude.getByRole('button', { name: 'Usage' }).click()
    expect(new URL((await claudeQuota).url()).searchParams.get('credential_mode')).toBe('dedicated')
    const claudeUsage = page.getByRole('dialog', { name: 'Claude Code usage' })
    await expect(claudeUsage.getByRole('progressbar', { name: 'Current session' })).toHaveAttribute('aria-valuenow', '18')
    await expect(claudeUsage.getByRole('progressbar', { name: 'Weekly limit · Sonnet' })).toHaveAttribute('aria-valuenow', '32')
    await page.keyboard.press('Escape')
    await claude.getByRole('button', { name: 'Switch account for Claude Code' }).click()
    await switchDialog.getByRole('button', { name: 'Use terminal account' }).click()
    await expect(claude).toContainText('Shared terminal account')

    // Switching back to Codex moves the default to a Codex model.
    await runsOn.getByRole('radio', { name: 'Codex' }).click()
    await expect(claudeAccount).toHaveCount(0)
    await defaultModel.click()
    await page.getByRole('option', { name: 'GPT-5.5', exact: true }).click()
    await expect(codex).toContainText('Default editor')
  } finally {
    await context.close()
  }
})

test('all editorial pickers hide models from signed-out accounts', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  try {
    const page = await context.newPage()
    let claudeSignedIn = true
    await page.route('**/v1/editorial/providers', async route => {
      const response = await route.fetch()
      const data = await response.json()
      await route.fulfill({ response, json: { providers: data.providers.map((provider: { provider: string }) => ({
        ...provider, signed_in: provider.provider === 'claude' && claudeSignedIn,
      })) } })
    })

    await page.goto('/settings/general')
    const defaultModel = page.getByRole('combobox', { name: 'Default model' })
    // The default is a Codex model and Codex is signed out, so choosing Claude Code moves the default there.
    await expect(defaultModel).toBeDisabled()
    await page.getByRole('radio', { name: 'Claude Code' }).click()
    await expect(defaultModel).toHaveText(/^Claude/)
    await defaultModel.click()
    const options = page.getByRole('listbox')
    await expect(options.getByRole('option')).toHaveCount(3)
    await expect(options.getByRole('option', { name: /GPT/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.goto('/')
    const scanModel = page.getByRole('combobox', { name: 'Editorial model' })
    await expect(scanModel).toHaveText('Claude Sonnet 5.5')
    await scanModel.click()
    await expect(options.getByRole('option', { name: /GPT/ })).toHaveCount(0)
    await page.keyboard.press('Escape')

    await page.goto('/jobs')
    await page.getByRole('button', { name: 'Clip a time range' }).click()
    const range = page.getByRole('dialog', { name: 'Clip a time range' })
    await expect(range.getByRole('combobox', { name: 'Editorial model' })).toHaveText('Claude Sonnet 5.5')
    await range.getByRole('combobox', { name: 'Editorial model' }).click()
    // The three Claude models, then the choice to skip the editor.
    await expect(options.getByRole('option')).toHaveCount(4)
    await expect(options.getByRole('option').last()).toHaveText(/No AI editor/)

    claudeSignedIn = false
    await page.goto('/')
    await expect(scanModel).toHaveText('Sign in to Claude Code in Settings')
    await expect(page.getByRole('button', { name: 'Find moments' })).toBeDisabled()
    // Signed out, a scan can still go ahead with no editor at all.
    await scanModel.click()
    await expect(options.getByRole('option')).toHaveCount(1)
    await options.getByRole('option', { name: /No AI editor/ }).click()
    await expect(scanModel).toHaveText('No AI editor')
  } finally {
    await context.close()
  }
})

test('owner edits streamer channels and changes the icon shown in the list', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 390, height: 844 } })
  try {
    const page = await context.newPage()
    if (!ownerSession) {
      await page.goto('/')
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
    }
    await page.goto('/streamers/streamer-one')
    await expect(page.getByRole('heading', { name: 'Fixture creator' })).toBeVisible()
    const channels = page.getByRole('region', { name: 'Linked channels' })
    await channels.getByLabel('Channel or video link').fill('https://www.twitch.tv/firstcreator')
    await channels.getByRole('button', { name: 'Add channel' }).click()
    await expect(channels.getByRole('link', { name: 'firstcreator' })).toHaveAttribute('href', 'https://www.twitch.tv/firstcreator')
    await channels.getByRole('button', { name: 'Edit firstcreator' }).click()
    await channels.getByLabel('Replace firstcreator').fill('https://www.twitch.tv/secondcreator')
    await channels.getByRole('button', { name: 'Save channel' }).click()
    await expect(channels.getByRole('link', { name: 'secondcreator' })).toBeVisible()
    await expect(channels.getByRole('link', { name: 'firstcreator' })).toHaveCount(0)
    await channels.getByRole('button', { name: 'Remove secondcreator' }).click()
    await channels.getByRole('button', { name: 'Remove channel', exact: true }).click()
    await expect(channels.getByRole('link', { name: 'secondcreator' })).toHaveCount(0)

    const icon = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 4
      const context = canvas.getContext('2d')!
      context.fillStyle = '#28b08b'
      context.fillRect(0, 0, 4, 4)
      return canvas.toDataURL().split(',')[1]
    })
    await page.locator('input[type=file]').setInputFiles({
      name: 'icon.png', mimeType: 'image/png', buffer: Buffer.from(icon, 'base64'),
    })
    await expect(page.getByRole('button', { name: 'Reset icon' })).toBeVisible()
    await page.getByRole('link', { name: 'All streamers' }).click()
    const streamer = page.getByRole('link', { name: /Fixture creator/ })
    await expect(streamer.locator('img')).toHaveAttribute('src', /^data:image\/webp;base64,/)
    await expect.poll(() => streamer.locator('img').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(128)
    await streamer.click()
    await page.getByRole('button', { name: 'Reset icon' }).click()
    await expect(page.getByRole('button', { name: 'Reset icon' })).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('recording shows ranked signal evidence and clears picks when fusion replaces moments', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 390, height: 844 } })
  const finish = Promise.withResolvers<void>()
  try {
    const page = await context.newPage()
    if (!ownerSession) {
      await page.goto('/')
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
    }
    const scanUrl = '/v1/scans/detection-scan'
    const url = 'https://www.youtube.com/watch?v=iatsOnNoLiI'
    const moment = { id: 11, start_ms: 1000, end_ms: 10000, anchor_ms: 4000, state: 'available',
      strength: 12.4, run_id: null, run: null, evidence: { summary: 'Audio change' } }
    const audio = { name: 'audio_rise', family: 'audio', producer: 'rolling-audio-v1', state: 'available' }
    const chat = { name: 'chat', family: 'audience', producer: 'chat-v1', state: 'available',
      reaction_delay_ms: 7000, observed_until_ms: 120000 }
    let fused = false
    await page.route(`**${scanUrl}`, route => route.fulfill({ json: {
      id: 'detection-scan', url, model: 'fixture-model', name: 'Detection fixture', created_at: '2026-11-23',
      state: fused ? 'ready' : 'scanning', coverage: [], gaps: [], scanned_through_ms: 120000, scan_end_ms: 120000,
      chat_replay_through_ms: fused ? null : 60000,
      signals: fused ? [audio, chat, { name: 'heatmap', family: 'audience', producer: null,
        state: 'unavailable', reason: 'no_heatmap' }] : null,
      signal_lanes: fused ? { step_ms: 1000, lanes: [
        { name: 'audio_rise', family: 'audio', unit: 'dB', values: Array.from({ length: 120 }, (_, second) => second === 4 ? 12.4 : 1) },
        { name: 'chat', family: 'audience', unit: 'weighted chatters', values: Array.from({ length: 120 }, (_, second) => second === 32 ? 30 : 2) },
      ] } : null,
      candidates: fused ? [
        { ...moment, id: 21, score: 0.1, evidence: { kind: 'fused', nominated_by: ['audio_rise'], summary: 'Audio change' } },
        { ...moment, id: 22, start_ms: 30000, end_ms: 40000, anchor_ms: 32000, strength: 3, score: 0.4,
          signals: [{ name: 'chat', family: 'audience', producer: 'chat-v1', percentile: 1,
            rank: 1, contribution: 0.4, nominated: true, peak_ms: 32000 }],
          evidence: { kind: 'fused', nominated_by: ['audio_rise', 'chat'], agreeing_families: ['audio', 'audience'],
            summary: 'Audio and chat peaked together', chat_words: ['<b>clip it</b>'] } },
      ] : [moment],
    } }))
    let submitted: number[] | undefined
    await page.route(`**${scanUrl}/picks`, async route => {
      submitted = route.request().postDataJSON().candidate_ids
      await route.fulfill({ json: { results: [{ candidate_id: 22, status: 'unknown' }] } })
    })
    await page.route('**/v1/events/stream', async route => {
      await finish.promise
      await route.fulfill({
        contentType: 'text/event-stream',
        body: 'id: 8\nevent: change\ndata: {"kind":"scan_updated","scan_id":"detection-scan","state":"ready"}\n\n',
      })
    })
    await page.goto('/recordings/detection-scan')
    const moments = page.getByRole('region', { name: 'Moments' })
    await expect(moments.getByText('+12.4 dB')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Detection signals' })).toHaveCount(0)
    await expect(page.getByRole('status', { name: 'Ranking progress' })).toContainText('Downloading chat replay: through 00:01:00 of 00:02:00')
    await expect(page.getByRole('progressbar', { name: 'Chat replay download' })).toBeVisible()
    await moments.getByRole('checkbox', { name: 'Select moment at 00:00:01' }).click()
    await expect(moments.getByRole('button', { name: 'Create 1 clip' })).toBeEnabled()
    fused = true
    finish.resolve()
    const signals = page.getByRole('list', { name: 'Detection signals' })
    await expect(signals).toContainText('Chat (delay 7 s) · until 00:02:00')
    await expect(signals).not.toContainText('Most replayed')
    await expect(moments.getByRole('button', { name: 'Create clips' })).toBeDisabled()
    const rows = moments.getByRole('button', { name: /Play moment at/ })
    await expect(rows.first()).toHaveAccessibleName('Play moment at 00:00:30')
    await expect(rows.first()).toContainText('Chat: “<b>clip it</b>”')
    await expect(rows.first().getByRole('img')).toHaveAccessibleName('Audio quiet, Chat top 0.1%')
    const why = page.getByRole('region', { name: 'Why this moment' })
    await expect(why).toContainText('100score · ranked 1 of 2 by agreement across signals')
    const scores = moments.getByTitle("Score out of 100, relative to this recording's best moment")
    await expect(scores).toHaveCount(2)
    await expect(scores.first()).toContainText('100')
    await expect(scores.last()).toContainText('25')
    await expect(why).toContainText('Top 0.1% of this stream · proposed it')
    await expect(why).toContainText('“<b>clip it</b>”')
    await expect(why).not.toContainText('Most replayed')
    const lanes = page.getByRole('region', { name: 'Signals across the stream' })
    await expect(lanes).toContainText('Chat moved 7 s earlier to meet what it reacts to.')
    await expect(lanes).not.toContainText('Most replayed')
    await moments.getByRole('button', { name: 'By time' }).click()
    await expect(rows.first()).toHaveAccessibleName('Play moment at 00:00:01')
    await moments.getByRole('checkbox', { name: 'Select moment at 00:00:30' }).click()
    await moments.getByRole('button', { name: 'Create 1 clip' }).click()
    await expect(moments.getByText('This moment was re-ranked, pick it again.')).toBeVisible()
    expect(submitted).toEqual([22])

    // A video whose embed never loads stops spinning and offers it on YouTube instead.
    await context.route(/youtube(-nocookie)?\.com|ytimg\.com|googlevideo\.com/, route => route.abort())
    await page.reload()
    await expect(page.getByText('YouTube will not play this video inside ClipFarm', { exact: false })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('link', { name: /on YouTube ↗$/ })).toHaveAttribute('href', /youtube\.com\/watch/)
  } finally {
    finish.resolve()
    await context.close()
  }
})

test('owner recovers the model account, works clip jobs, reviews the queue and reads activity', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.goto('/')
  const navigation = page.getByRole('navigation', { name: 'Workspace' })

  // A stalled model account explains itself and can be resumed from any page.
  const account = page.getByRole('alert', { name: 'Editorial account' })
  await expect(account).toContainText('has reached its usage limit.')
  // The raw reason code stays in the debug log, not on the page.
  await expect(account).not.toContainText('Usage limit.')
  await account.getByRole('button', { name: 'Resume' }).click()
  await expect(page.getByText('Clip jobs resumed', { exact: false })).toBeVisible()
  await expect(account).toHaveCount(0)

  // A Claude sign-in wait can be resumed while the workspace default is Codex.
  let claudeWaiting = true
  await page.route('**/v1/agent/status', route => route.fulfill({ json: {
    state: 'ready', active_invocations: 0, editorial_enabled: true, default_provider: 'codex',
    providers: [
      { provider: 'codex', state: 'ready', active_invocations: 0 },
      { provider: 'claude', state: claudeWaiting ? 'auth_required' : 'ready', active_invocations: 0 },
    ],
  } }))
  await page.route('**/v1/operations/resume-account?provider=claude', route => {
    claudeWaiting = false
    return route.fulfill({ json: { provider: 'claude', state: 'ready' } })
  })
  await page.reload()
  const claudeAccount = page.getByRole('alert', { name: 'Claude Code editorial account' })
  await expect(claudeAccount).toContainText('Claude Code needs you to sign in again.')
  await claudeAccount.getByRole('button', { name: 'Resume' }).click()
  await expect(claudeAccount).toHaveCount(0)
  await page.unroute('**/v1/agent/status')
  await page.unroute('**/v1/operations/resume-account?provider=claude')

  // Clip jobs: cancel a running job, retry a failed one.
  await navigation.getByRole('link', { name: 'Clip jobs' }).click()
  await expect(page.getByRole('heading', { name: 'Clip jobs' })).toBeVisible()
  const running = page.getByRole('row', { name: /Rodeo night.*Running/ })
  await expect(running.getByRole('link', { name: 'Rodeo night' })).toHaveAttribute('href', '/runs/fixture-running')
  await expect(running.getByRole('link', { name: 'Recording' })).toHaveAttribute('href', '/recordings/recording-one')
  await expect(running.getByRole('link', { name: 'Open source' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=iatsOnNoLiI&t=30')
  await expect(running.getByText('+8.1 dB audio rise')).toBeVisible()
  await running.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByText('Clip job cancelled')).toBeVisible()
  await page.getByRole('tab', { name: /Failed/ }).click()
  const failed = page.getByRole('row', { name: /Fixture creator.*Failed/ })
  await expect(failed.getByRole('link', { name: 'Open source' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=iatsOnNoLiI')
  await expect(failed.getByText(/audio rise/)).toHaveCount(0)
  await failed.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Clip job requeued')).toBeVisible()

  // A known range becomes one clip job without a scan.
  await page.getByRole('button', { name: 'Clip a time range' }).click()
  const range = page.getByRole('dialog', { name: 'Clip a time range' })
  await range.getByLabel('Recording link').fill('https://www.youtube.com/watch?v=iatsOnNoLiI')
  await range.getByLabel('Start (seconds)').fill('5')
  await range.getByLabel('End (seconds)').fill('20')
  await range.getByRole('combobox', { name: 'Editorial model' }).click()
  await page.getByRole('option', { name: 'Claude Opus 5.5', exact: true }).click()
  const imported = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/v1/imports')
  await range.getByRole('button', { name: 'Queue clip' }).click()
  expect((await imported).postDataJSON()).toMatchObject({ model: 'claude-opus-5-5' })
  await expect(range.getByRole('alert')).toBeVisible()
  await range.getByRole('button', { name: 'Queue clip' }).click()
  await expect(page).toHaveURL(/\/runs\/sample-run$/)
  await expect(page.getByText('Clip job queued for the chosen range')).toBeVisible()

  // Review opens on the clips waiting for review; a decision by keyboard moves on.
  await navigation.getByRole('link', { name: 'Review' }).click()
  await expect(page).toHaveURL(/\/review(\?|$)/)
  await expect(page.getByRole('button', { name: /^To review 1/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /Fixture clip/ })).toHaveAttribute('aria-pressed', 'true')
  // The clip under review opens on its own page too.
  await expect(page.getByRole('link', { name: 'Open clip page' })).toHaveAttribute('href', '/clips/sample-run')
  await expect.poll(() => page.getByRole('region', { name: /Video Player/ }).locator('video').evaluate((video: HTMLVideoElement) => video.readyState)).toBeGreaterThan(0)
  await page.keyboard.press('a')
  await expect(page.getByText('Clip approved')).toBeVisible()
  await expect(navigation.getByRole('link', { name: 'Review', exact: true })).not.toHaveAttribute('aria-description', /clip to review/)
  await expect(page.getByText('Nothing waiting for review.', { exact: false })).toBeVisible()
  // The old address still works and lands on Review with its filters.
  await page.goto('/clips?status=review')
  await expect(page).toHaveURL(/\/review\?status=review$/)

  // Compare an approved clip from the queue and restore focus when closing the dialog.
  await page.getByRole('button', { name: /^Approved/ }).click()
  await page.getByRole('button', { name: /Fixture clip/ }).click()
  const compareButton = page.getByRole('button', { name: 'Compare revisions' })
  await compareButton.click()
  const comparison = page.getByRole('dialog', { name: 'Compare revisions' })
  await expect(comparison).toBeVisible()
  const left = comparison.getByRole('group', { name: 'Left revision' })
  const right = comparison.getByRole('group', { name: 'Right revision' })
  await expect(left).toContainText('Revision 1')
  await expect(right).toContainText('Revision 2 (current)')
  await left.getByRole('combobox').click()
  await page.getByRole('option', { name: 'Revision 2 (current)' }).click()
  await expect(left.getByRole('combobox')).toHaveText('Revision 2 (current)')
  await page.keyboard.press('Escape')
  await expect(comparison).toBeHidden()
  await expect(compareButton).toBeFocused()
  await expect(page.getByRole('button', { name: /Fixture clip/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Change decision' }).click()
  await expect(page.getByText('Currently approved')).toBeVisible()
  const ownerDecision = page.getByRole('group', { name: 'Owner decision' })
  await expect(ownerDecision.getByRole('button', { name: 'Reject' })).toBeEnabled()
  await expect(ownerDecision.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Change decision' })).toBeFocused()
  await expect(page.getByRole('link', { name: 'Open clip page' })).toBeVisible()
  const clipActions = page.getByRole('button', { name: 'More clip actions' })
  await clipActions.click()
  await page.getByRole('menuitem', { name: 'Delete clip' }).click()
  const deleteFromQueue = page.getByRole('dialog', { name: 'Delete Fixture clip?' })
  await expect(deleteFromQueue).toBeVisible()
  await deleteFromQueue.getByRole('button', { name: 'Keep it' }).click()
  await expect(clipActions).toBeFocused()

  // The dedicated clip page keeps the same review tools.
  await page.goto('/clips/sample-run')
  await page.getByRole('button', { name: 'Review history' }).click()
  await expect(page.getByText('Edit requests')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Download' })).toHaveAttribute('href', /\/v1\/artifacts\//)
  await page.setViewportSize({ width: 390, height: 844 })
  await compareButton.click()
  await right.getByRole('combobox').scrollIntoViewIfNeeded()
  await expect(comparison.getByRole('button', { name: 'Close', exact: true })).toBeInViewport()
  await comparison.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(comparison).toBeHidden()
  await page.setViewportSize({ width: 1440, height: 900 })

  // Activity: events grouped under their recording and clip, colour-coded by type, filterable, routine on request.
  await navigation.getByRole('link', { name: 'Activity' }).click()
  const grouped = page.getByLabel('Activity by recording')
  await expect(grouped).toContainText('Recording')
  await expect(grouped).toContainText('Clip · Fixture clip')
  await expect(grouped).toContainText('Clip rendered')
  await expect(grouped).not.toContainText('Worker picked up')
  await page.getByRole('switch').click()
  await expect(grouped).toContainText('Worker picked up the prepare stage')
  const filters = page.getByRole('group', { name: 'Filter by event type' })
  await filters.getByRole('button', { name: /Recordings/ }).click()
  await expect(grouped).not.toContainText('Clip rendered')
  await expect(grouped).toContainText('Partly scanned')
  await page.getByRole('button', { name: 'Show all' }).click()
  await page.getByRole('tab', { name: 'Timeline' }).click()
  await expect(page.getByRole('list', { name: 'Activity history' })).toContainText('Clip rendered')

  // Dashboard figures and storage, then deletion that names the item and reports freed space.
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  const figures = page.getByRole('region', { name: 'How it is going' })
  await expect(figures).toContainText('30%')
  await expect(figures).toContainText('12 of 40 moments picked')
  await navigation.getByRole('link', { name: 'Settings' }).click()
  await page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: 'System' }).click()
  await expect(page.getByLabel('Clip storage', { exact: true })).toContainText('1.2 GB of 5.0 GB used')
  await page.goto('/clips?status=approved&clip=fixture-still')
  await page.getByRole('button', { name: 'More clip actions' }).click()
  await page.getByRole('menuitem', { name: 'Delete clip' }).click()
  const confirm = page.getByRole('dialog', { name: /^Delete .+\?$/ })
  await expect(confirm).toContainText('Moves this clip to the archive')
  await confirm.getByRole('button', { name: 'Move to archive' }).click()
  await expect(page.getByText(/^Moved .+ to the archive$/)).toBeVisible()
  await expect(page).toHaveURL(/\/review\?status=approved&clip=sample-run$/)
  await expect(page.getByRole('button', { name: /Fixture still/ })).toHaveCount(0)
  // Archived clips wait with their files; the page shows it as archived, and only the archive deletes for good.
  await page.goto('/clips/fixture-still')
  await expect(page.getByText(/This clip is in the archive since/)).toBeVisible()
  await navigation.getByRole('link', { name: 'Archive' }).click()
  const archived = page.getByRole('list', { name: 'Archived clips' })
  await expect(archived).toContainText('Fixture still')
  await page.getByRole('checkbox', { name: 'Select Fixture still' }).click()
  await page.getByRole('button', { name: 'Delete for good' }).click()
  await page.getByRole('dialog', { name: 'Delete 1 clip for good?' }).getByRole('button', { name: 'Delete for good' }).click()
  await expect(page.getByText('Deleted 1 clip for good and freed 12 MB.')).toBeVisible()
  await expect(page.getByText('The archive is empty', { exact: true })).toBeVisible()

  // Errors say what failed and what to do, inside the block, with a retry; unknown addresses get a page of their own.
  await expect(page.getByRole('alert', { name: 'Connection status' })).toHaveCount(0)
  await page.goto('/clips/missing-clip')
  const failure = page.getByRole('alert').filter({ hasText: "Couldn't load this clip." })
  await expect(failure).toContainText('We couldn’t find that.')
  // Only a short code is shown; the request itself stays in the debug log.
  await failure.getByText('Details', { exact: true }).click()
  await expect(failure).toContainText('Error 404')
  await expect(failure).not.toContainText('/v1/')
  await expect(failure.getByRole('button', { name: 'Retry' })).toBeEnabled()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'We couldn’t find that.' })).toBeVisible()
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()

  // A matching clip may only appear on a later page.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route(/\/v1\/clips\?/, (route) => {
    const params = new URL(route.request().url()).searchParams
    const pageSize = Number(params.get('limit'))
    const clip = (id: number, title: string) => ({
      run_id: `paginated-${id}`, state: 'succeeded', disposition: 'keep',
      current_revision_id: id, approved_revision_id: null, created_at: '2026-01-01T00:00:00Z',
      decision: { title },
    })
    return route.fulfill({ json: params.has('before')
      ? [clip(1, 'Older match')]
      : Array.from({ length: pageSize }, (_, index) => clip(pageSize + 1 - index, 'Newer clip')) })
  })
  await page.goto('/clips?status=all&q=older')
  await expect(page.getByText('No loaded clips match your filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Load more' }).click()
  await expect(page.getByRole('button', { name: /Older match/ })).toBeVisible()

  // A long desktop queue scrolls within its own panel and keeps keyboard selection in view.
  await page.setViewportSize({ width: 1440, height: 650 })
  await page.goto('/clips?status=all')
  const queue = page.getByRole('list', { name: 'Clips', exact: true })
  const rows = queue.getByRole('button')
  await expect(rows.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Load more' })).toBeInViewport()
  for (let index = 1; index <= 8; index++) {
    await page.keyboard.press('j')
    await expect(rows.nth(index)).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(rows.nth(8)).toBeInViewport({ ratio: 0.98 })
  expect(await queue.evaluate(list => list.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await context.close()
})

test('a paused editor offers to move waiting jobs to the chosen one and to retry an unclear request', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    let codexWaiting = 3
    await page.route('**/v1/agent/status', route => route.fulfill({ json: {
      state: 'ready', reason: null, reset_at: null, active_invocations: 0, editorial_enabled: true, default_provider: 'claude',
      providers: [
        { provider: 'codex', state: 'blocked', reason: 'ambiguous_invocation', reset_at: null, active_invocations: 1, unresolved_invocations: 1, waiting_runs: codexWaiting },
        { provider: 'claude', state: 'ready', reason: null, reset_at: null, active_invocations: 0, unresolved_invocations: 0, waiting_runs: 0 },
      ],
    } }))
    const moves: string[] = []
    await page.route('**/v1/operations/move-waiting-runs*', route => {
      moves.push(new URL(route.request().url()).searchParams.get('provider') ?? '')
      return route.fulfill({ json: { moved: 3, provider: 'claude' } })
    })
    const resumes: string[] = []
    await page.route('**/v1/operations/resume-account*', route => {
      resumes.push(new URL(route.request().url()).search)
      return route.fulfill({ json: { provider: 'codex', state: 'ready' } })
    })

    await page.goto('/jobs')
    const codex = page.getByRole('alert', { name: 'Codex editorial account' })
    // Claude Code is the chosen editor, so the banner is about the jobs still waiting on Codex.
    await expect(codex).toContainText('3 clip jobs are waiting for Codex.')
    await expect(codex).toContainText('Codex paused your clip jobs, and you’re using Claude Code now.')
    await expect(codex).toContainText('ended without a clear result')
    // An unclear request is not a running one, so the owner is never told to wait for it.
    await expect(codex).not.toContainText('once the current request finishes')
    await codex.getByRole('button', { name: 'Use Claude Code instead' }).click()
    await expect(page.getByText('Moved 3 clip jobs to Claude Code')).toBeVisible()
    expect(moves).toEqual(['codex'])
    await codex.getByRole('button', { name: 'Retry and resume' }).click()
    await expect(page.getByText('Clip jobs resumed')).toBeVisible()
    expect(resumes).toEqual(['?provider=codex&retry_unresolved=true'])
    // With nothing left waiting on it, an editor the owner is not using stays out of sight.
    codexWaiting = 0
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Clip jobs' })).toBeVisible()
    await expect(codex).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('owner selects several gallery clips and deletes them together', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    // A copy of the fixture clip that deletes cleanly; the fixture refuses to delete sample-run with 409.
    let copyDeleted = false
    await page.route('**/v1/clips/gallery*', async route => {
      const response = await route.fetch()
      const clips = await response.json() as { run_id: string; decision: { title: string } }[]
      const sample = clips.find(clip => clip.run_id === 'sample-run')
      if (!sample) throw new Error('The fixture gallery has no sample-run clip')
      const copy = { ...sample, run_id: 'gallery-copy', decision: { ...sample.decision, title: 'Gallery copy' } }
      await route.fulfill({ response, json: copyDeleted ? [sample] : [sample, copy] })
    })
    // The copy archives; sample-run is still being worked on, so the fixture leaves it out.
    await page.route('**/v1/archive', route => {
      if (route.request().method() !== 'POST') return route.fallback()
      copyDeleted = true
      return route.fulfill({ json: { archived: ['gallery-copy'] } })
    })

    await page.goto('/gallery?group=none')
    const posters = page.getByRole('list', { name: 'Gallery clips' })
    await expect(posters.getByRole('listitem')).toHaveCount(2)
    await page.getByRole('button', { name: 'Select', exact: true }).click()
    const bar = page.getByRole('toolbar', { name: 'Selected clips' })
    await expect(bar).toContainText('Select clips')
    // While selecting, clicking a poster toggles it instead of opening the clip.
    await posters.getByRole('link', { name: /Gallery copy/ }).click()
    await expect(page).toHaveURL(/\/gallery\?group=none$/)
    await expect(page.getByRole('checkbox', { name: 'Select Gallery copy' })).toHaveAttribute('aria-checked', 'true')
    await bar.getByRole('button', { name: 'Select all 2 shown' }).click()
    await expect(bar).toContainText('2 clips selected')

    await bar.getByRole('button', { name: 'Delete 2 clips' }).click()
    const dialog = page.getByRole('dialog', { name: 'Delete 2 clips?' })
    await expect(dialog).toContainText('Moves these clips to the archive')
    await dialog.getByRole('button', { name: 'Move 2 clips to the archive' }).click()
    await expect(page.getByText('Moved 1 clip to the archive')).toBeVisible()
    await expect(page.getByText(/Couldn’t archive 1 clip\./)).toBeVisible()
    await expect(posters.getByRole('listitem')).toHaveCount(1)
    await expect(bar).toContainText('1 clip selected')
    await page.keyboard.press('Escape')
    await expect(bar).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('owner reorders and removes layout layers from the layers list', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    await page.goto('/layouts/new')
    await page.getByRole('combobox', { name: 'Start from' }).click()
    await page.getByRole('option', { name: 'Camera in a corner' }).click()
    const frame = page.getByRole('group', { name: 'Clip frame' })
    const panels = frame.getByRole('button', { name: /^Panel \d/ })
    await expect(frame.getByRole('button', { name: 'Panel 2: webcam' })).toBeVisible()

    // The list runs top layer first: moving the webcam down sends it behind the gameplay.
    await page.getByRole('button', { name: 'Move Webcam (panel 2) down' }).click()
    await expect(frame.getByRole('button', { name: 'Panel 1: webcam' })).toBeVisible()
    // The selected gameplay panel keeps its selection as it moves up.
    await expect(page.getByRole('heading', { name: 'Panel 2 of 2' })).toBeVisible()

    // Dragging a row onto another moves it to that position.
    const layers = page.getByRole('list', { name: 'Panels' })
    await expect(page.getByRole('list', { name: 'Always on top' })).toContainText('Captions')
    const gameplayRow = layers.getByRole('listitem').filter({ hasText: 'Gameplay' })
    const webcamRow = layers.getByRole('listitem').filter({ hasText: 'Webcam' })
    await webcamRow.dragTo(gameplayRow)
    await expect(frame.getByRole('button', { name: 'Panel 2: webcam' })).toBeVisible()

    await page.getByRole('button', { name: 'Remove Gameplay (panel 1)' }).click()
    await expect(panels).toHaveCount(1)
    await expect(frame.getByRole('button', { name: 'Panel 1: webcam' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Remove Webcam (panel 1)' })).toBeDisabled()
  } finally {
    await context.close()
  }
})

test('owner designs a custom layout and makes it the workspace default', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    await page.goto('/settings/clips')
    await page.getByRole('link', { name: 'Manage layouts' }).click()
    await expect(page.getByRole('heading', { name: 'Layouts' })).toBeVisible()
    await expect(page.getByText('No custom layouts yet.', { exact: false })).toBeVisible()
    await page.getByRole('link', { name: 'New layout' }).click()

    await page.getByRole('combobox', { name: 'Start from' }).click()
    await page.getByRole('option', { name: 'Camera in a corner' }).click()
    await page.getByLabel('Layout name').fill('Corner cam')
    const webcam = page.getByRole('button', { name: 'Panel 2: webcam' })
    await webcam.click()
    await expect(page.getByRole('heading', { name: 'Panel 2 of 2' })).toBeVisible()
    const top = page.getByLabel('Top', { exact: true })
    await expect(top).toHaveValue('1140')
    await webcam.press('ArrowUp')
    await expect(top).toHaveValue('1138')
    // The captions drag anywhere over the panels and can be set exactly once selected.
    const captions = page.getByRole('group', { name: 'Clip frame' }).getByRole('button', { name: 'Captions', exact: true })
    const group = await captions.boundingBox()
    if (!group) throw new Error('Captions are not visible')
    await page.mouse.move(group.x + group.width / 2, group.y + group.height / 2)
    await page.mouse.down()
    await page.mouse.move(group.x + group.width / 2 - 40, group.y + group.height / 2 + 100, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByRole('heading', { name: 'Captions', exact: true })).toBeVisible()
    await expect(page.getByLabel('Caption down')).not.toHaveValue('960')
    await expect(page.getByLabel('Caption across')).not.toHaveValue('540')
    await page.getByRole('button', { name: 'Centre across' }).click()
    await expect(page.getByLabel('Caption across')).toHaveValue('540')
    // Fonts and sizes for the title and captions are saved with the layout; the Text tab follows the selected layer.
    await page.getByRole('tab', { name: 'Text' }).click()
    await page.getByLabel('Size', { exact: true }).fill('100')
    // Text styles in the manner of CSS: colour, weight, case, stroke.
    await page.getByLabel('Text colour').fill('#ff3366')
    await page.getByRole('button', { name: 'Bold' }).click()
    await page.getByRole('button', { name: 'As written' }).click()
    await page.getByLabel('Width', { exact: true }).fill('3')
    await expect(page.getByRole('group', { name: 'Clip frame' }).getByRole('button', { name: 'Captions', exact: true }).locator('span').first())
      .toHaveCSS('color', 'rgb(255, 51, 102)')
    // An uploaded font joins the list and is chosen at once.
    await page.locator('input[type=file]').setInputFiles({ name: 'display.ttf', mimeType: 'font/ttf', buffer: Buffer.from('fixture font') })
    await expect(page.getByText('Added Fixture Display')).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Captions font' })).toHaveText('Fixture Display')
    await page.getByRole('button', { name: 'Delete this font' }).click()
    await expect(page.getByText('Font deleted')).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Captions font' })).toHaveText('Archivo Black')
    await expect(page.getByRole('combobox', { name: 'Title font' })).toHaveCount(0)
    await page.getByRole('combobox', { name: 'Add layer' }).click()
    await page.getByRole('option', { name: 'Title band' }).click()
    await expect(page.getByRole('heading', { name: 'Title band', exact: true })).toBeVisible()
    await page.getByRole('tab', { name: 'Text' }).click()
    await page.getByRole('combobox', { name: 'Title font' }).click()
    await page.getByRole('option', { name: 'Anton' }).click()
    await webcam.click()
    await expect(page.getByRole('tab', { name: 'Text' })).toBeDisabled()
    const saving = page.waitForRequest((request) => request.method() === 'POST' && new URL(request.url()).pathname === '/v1/layouts')
    await page.getByRole('button', { name: 'Save layout' }).click()
    const saved = (await saving).postDataJSON().spec.typography
    expect(saved.title).toMatchObject({ font: 'anton', size: 58, color: null, align: 'center' })
    expect(saved.captions).toMatchObject({ font: 'archivo-black', size: 100, color: '#ff3366', bold: false, case: 'as_written', stroke_width: 3 })
    await expect(page).toHaveURL(/\/layouts\/11111111-1111-4111-8111-000000000001$/)

    await page.getByRole('button', { name: 'Render exact preview' }).click()
    await expect(page.getByRole('img', { name: 'Rendered layout preview' })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.goto('/layouts')
    await expect(page.getByRole('list', { name: 'Custom layouts' })).toContainText('Corner cam')
    await page.goto('/settings/clips')
    await page.getByRole('combobox', { name: 'Default clip layout' }).click()
    await page.getByRole('option', { name: 'Custom · Corner cam' }).click()
    await expect(page.getByRole('combobox', { name: 'Default clip layout' })).toContainText('Custom · Corner cam')
  } finally {
    await context.close()
  }
})

test('owner sees why the editor skipped a picked moment and which jobs were deleted', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1280, height: 900 } })
  try {
    const page = await context.newPage()
    const url = 'https://www.youtube.com/watch?v=iatsOnNoLiI'
    const verdict = {
      stage: 'select', outcome: 'reject',
      reason: 'Routine map navigation with no clear reaction or payoff.',
      concerns: ['No complete setup-payoff arc', 'Streamer reaction is too subdued'],
    }
    const run = { id: 'skipped-run', state: 'succeeded', disposition: 'reject', current_revision_id: null, created_at: '2026-11-24',
      source_metadata: { credit: { creator: 'Fixture creator', original_url: url }, video_link: { start_ms: 1000, end_ms: 10000, url },
        origin: { scan_id: 'skipped-scan' } },
      jobs: [{ id: 1, stage: 'select', status: 'succeeded', attempts: 1, revision: 0 }], invocations: [], editorial: verdict,
      passed_moment: { source_artifact_id: 'b'.repeat(64), pass_job_id: 1 } }
    let passJobId = run.passed_moment.pass_job_id
    let queued = false
    const recoveryCommands: unknown[] = []
    await page.route('**/v1/jobs/counts*', route => route.fulfill({ json: { passed: queued ? 0 : 1 } }))
    await page.route(/\/v1\/jobs\?.*\bgroup=passed\b/, route => route.fulfill({ json: queued ? [] : [run] }))
    await page.route('**/v1/jobs/skipped-run/recover-pass', async (route) => {
      const command = route.request().postDataJSON()
      recoveryCommands.push(command)
      if (command.action === 'make_clip') queued = true
      else passJobId += 1
      await route.fulfill({ status: 202, json: { id: run.id } })
    })
    await page.route('**/v1/scans/skipped-scan', route => route.fulfill({ json: {
      id: 'skipped-scan', url, model: 'fixture-model', name: 'Skipped fixture', created_at: '2026-11-24',
      state: 'ready', coverage: [[0, 120000]], gaps: [], scanned_through_ms: 120000, scan_end_ms: 120000,
      candidates: [{ id: 21, start_ms: 1000, end_ms: 10000, anchor_ms: 4000, strength: 12.4, state: 'queued',
        evidence: { summary: 'Audio change' }, preview_url: url, run_id: run.id,
        run: { state: 'succeeded', disposition: 'reject', current_revision_id: null, editorial: verdict } },
      { id: 22, start_ms: 30000, end_ms: 45000, anchor_ms: 36000, strength: 8.1, state: 'queued',
        evidence: { summary: 'Loud moment' }, preview_url: url, run_id: 'deleted-run',
        run: { state: 'failed', disposition: null, current_revision_id: null, deleted_at: '2026-11-23', clip_deleted_at: '2026-11-23' } }],
    } }))
    await page.route('**/v1/jobs/skipped-run', route => route.fulfill({ json: queued
      ? { ...run, state: 'queued', disposition: null, passed_moment: null }
      : { ...run, passed_moment: { ...run.passed_moment, pass_job_id: passJobId } } }))
    await page.goto('/recordings/skipped-scan')
    if (!ownerSession) {
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
    }
    const recordingClips = page.getByRole('region', { name: /Clips from this recording/ })
    await expect(recordingClips.getByText('No clips yet.', { exact: false })).toBeVisible()
    const deleted = page.getByRole('listitem').filter({ hasText: 'Clip job deleted' })
    await expect(deleted.getByRole('status')).toHaveText('Clip job deleted')
    await expect(deleted.getByRole('link', { name: 'Details' })).toHaveCount(0)
    const row = page.getByRole('listitem').filter({ hasText: 'Editor skipped this moment' })
    await expect(row.getByText(verdict.reason)).toBeVisible()
    const player = page.getByRole('figure')
    await expect(player.getByText('Why the editor skipped it')).toBeVisible()
    await expect(player.getByText('Streamer reaction is too subdued')).toBeVisible()
    await row.getByRole('link', { name: 'Details' }).click()
    await expect(page.getByText('Editor passed · no clip')).toBeVisible()
    await expect(page.getByText('Why the editor skipped it')).toBeVisible()
    await expect(page.getByText('No complete setup-payoff arc')).toBeVisible()
    const video = page.getByRole('region', { name: 'Recorded moment' }).locator('video')
    await expect(video).toHaveAttribute('src', `/v1/artifacts/${run.passed_moment.source_artifact_id}`)
    await expect.poll(() => video.evaluate((player) => (player as HTMLVideoElement).readyState)).toBeGreaterThan(0)
    await page.getByRole('link', { name: 'Passed jobs' }).click()
    await expect(page.getByRole('tab', { name: /Passed\s*1/ })).toBeVisible()
    const passedRow = page.getByRole('row').filter({ hasText: verdict.reason })
    await expect(passedRow.getByText('Editor passed · no clip')).toBeVisible()
    await passedRow.getByRole('link', { name: 'Skipped fixture' }).click()
    await page.getByRole('button', { name: 'Ask the editor again' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ask the editor again' })
    await expect(dialog.getByText(/one editor call/)).toBeVisible()
    await dialog.getByLabel('Note for the editor').fill('The joke at 0:42 is the clip')
    await dialog.getByRole('button', { name: 'Ask again' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Make clip anyway' })).toBeEnabled()
    await expect.poll(() => recoveryCommands).toEqual([{ action: 'ask_again', pass_job_id: 1, note: 'The joke at 0:42 is the clip' }])
    await page.getByRole('button', { name: 'Make clip anyway' }).click()
    await expect(page.getByText('Queued', { exact: true }).first()).toBeVisible()
    expect(recoveryCommands.at(-1)).toEqual({ action: 'make_clip', pass_job_id: 2 })
  } finally {
    await context.close()
  }
})

test('owner previews a date range and confirms clearing rendered clips', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, timezoneId: 'Australia/Sydney' })
  try {
    const page = await context.newPage()
    const clearPath = '/v1/storage/clips/clear'
    const writes: unknown[] = []
    page.on('request', request => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === clearPath) writes.push(request.postDataJSON())
    })
    await page.goto('/settings/system')
    const open = page.getByRole('button', { name: 'Clear clips…' })
    const dialog = page.getByRole('dialog', { name: 'Clear clips' })
    await open.click()
    const dateRange = dialog.getByRole('combobox', { name: 'Date range' })
    await expect(dateRange).toHaveText('Today')
    await expect(dialog.getByText('1 clip will be removed.', { exact: false })).toBeVisible()
    await dateRange.click()
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText([
      'Today', 'Last 7 days', 'Last 14 days', 'Last 30 days', 'All time',
    ])
    const request = page.waitForRequest(req => new URL(req.url()).pathname === clearPath && req.method() === 'GET')
    await page.getByRole('option', { name: 'Last 7 days' }).click()
    const start = await page.evaluate(() => {
      const now = new Date()
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).toISOString()
    })
    expect(new URL((await request).url()).searchParams.get('rendered_from')).toBe(start)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
    expect(writes).toHaveLength(0)

    await open.click()
    await dateRange.click()
    await page.getByRole('option', { name: 'All time' }).click()
    await expect(dialog.getByText('2 clips will be removed.', { exact: false })).toBeVisible()
    await expect(dialog.getByText('Skipping 1 clip with work in progress.', { exact: false })).toBeVisible()
    await dialog.getByRole('button', { name: 'Clear 2 clips' }).click()
    await expect(dialog).toBeHidden()
    expect(writes).toEqual([{
      rendered_from: null, rendered_before: expect.any(String), selection: 'a'.repeat(64),
    }])
    await expect(page.getByText('Cleared 2 clips.', { exact: false })).toBeVisible()
    await expect(page.getByLabel('Clip storage').getByText(/512 MB of/)).toBeVisible()
  } finally {
    await context.close()
  }
})

test('failed optional reads and media leave the rest of the workspace usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  try {
    const page = await context.newPage()
    let failQuality = true
    let failStream = true
    let failProviders = false
    let backendOffline = false
    await page.route('**/health/ready', route => backendOffline ? route.fulfill({ status: 502, json: {} }) : route.continue())
    await page.route('**/v1/quality', route => failQuality ? route.fulfill({ status: 503, json: {} }) : route.continue())
    await page.route('**/v1/events/stream', route => failStream
      ? route.fulfill({ status: 200, contentType: 'text/event-stream', body: '' }) : route.continue())
    await page.route('**/v1/editorial/providers', route => failProviders
      ? route.fulfill({ status: backendOffline ? 502 : 503, json: {} }) : route.continue())
    await page.goto('/')
    const quality = page.getByRole('region', { name: 'How it is going' })
    await expect(quality.getByRole('alert')).toContainText("Couldn't load the quality figures")
    await expect(page.getByText('Live updates interrupted. Reconnecting…')).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Recording link' })).toBeEditable()
    const findMoments = page.getByRole('button', { name: 'Find moments' })
    await expect(findMoments).toBeEnabled()
    await expect(page.getByRole('region', { name: 'Recent recordings' }).getByRole('link', { name: /Rodeo night/ })).toBeVisible()
    failQuality = false
    await quality.getByRole('button', { name: 'Retry' }).click()
    await expect(quality.getByText('Pick rate', { exact: true })).toBeVisible()
    failProviders = true
    failStream = false
    await expect(page.getByText('Live updates interrupted. Reconnecting…')).toBeHidden({ timeout: 10_000 })
    await expect(page.getByText("Couldn't refresh AI editor models.")).toBeVisible()
    await expect(findMoments).toBeEnabled()

    backendOffline = true
    failStream = true
    const backendStatus = page.getByRole('alert', { name: 'Connection status' })
    await expect(backendStatus.getByText('ClipFarm is offline', { exact: true })).toBeVisible({ timeout: 15_000 })
    const modelNotice = page.getByRole('status').filter({ hasText: "Couldn't refresh AI editor models." })
    await expect(modelNotice).toBeVisible()
    await modelNotice.getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByText("Couldn't refresh AI editor models.")).toBeHidden()
    await expect(page.getByText('Live updates interrupted. Reconnecting…')).toBeHidden()
    await expect(quality.getByText('Pick rate', { exact: true })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Recording link' })).toBeEditable()
    backendOffline = false
    failStream = false
    failProviders = false
    await backendStatus.getByRole('button', { name: 'Check connection' }).click()
    await expect(backendStatus).toBeHidden()

    await page.route('**/v1/layouts', route => route.fulfill({ status: 503, json: {} }))
    await page.goto('/settings/clips')
    await expect(page.getByText("Couldn't load custom layouts.")).toBeVisible()
    await page.getByRole('combobox', { name: 'Default clip layout' }).click()
    await expect(page.getByRole('option', { name: 'Gameplay crop', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')

    await page.route('**/v1/artifacts/*', route => route.fulfill({ status: 404, json: {} }))
    await page.goto('/recordings/recording-one')
    await page.getByRole('button', { name: /(?:Draw|Adjust) webcam box/ }).click()
    const dialog = page.getByRole('dialog', { name: 'Draw the webcam box' })
    await expect(dialog.getByRole('alert')).toContainText("Couldn't load the webcam preview")
    await expect(dialog.getByRole('button', { name: 'Save webcam box' })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('region', { name: 'Moments', exact: true })).toBeVisible()
  } finally {
    await context.close()
  }
})

test('a long moments list scrolls inside its panel on a phone', async ({ browser, baseURL }) => {
  const viewport = { width: 390, height: 844 }
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport })
  try {
    const page = await context.newPage()
    const url = 'https://www.youtube.com/watch?v=iatsOnNoLiI'
    const candidates = Array.from({ length: 30 }, (_, index) => ({
      id: 100 + index, start_ms: index * 60_000, end_ms: index * 60_000 + 30_000, anchor_ms: index * 60_000 + 10_000,
      strength: 10, state: 'available', evidence: { summary: 'Loud moment' }, preview_url: url, run_id: null, run: null,
    }))
    await page.route('**/v1/scans/long-scan', route => route.fulfill({ json: {
      id: 'long-scan', url, model: 'fixture-model', name: 'Long fixture', created_at: '2026-11-25', state: 'ready',
      coverage: [[0, 1_800_000]], gaps: [], scanned_through_ms: 1_800_000, scan_end_ms: 1_800_000, candidates,
    } }))
    await page.goto('/recordings/long-scan')
    if (!ownerSession) {
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
    }
    const list = page.locator('.moments-list')
    await expect(list.getByRole('listitem')).toHaveCount(30)
    const box = await list.boundingBox()
    expect(box?.height ?? Infinity).toBeLessThanOrEqual(viewport.height * 0.7 + 1)
    expect(await list.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true)
  } finally {
    await context.close()
  }
})

test('owner switches the AI editor off so picks render as picked', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  try {
    const page = await context.newPage()
    await page.goto('/settings/general')
    if (!ownerSession) {
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
    }
    const editor = page.getByRole('switch', { name: 'AI editor' })
    await expect(editor).toBeChecked()
    await expect(page.getByText('On: the AI editor chooses', { exact: false })).toBeVisible()
    // Recording names from the editor can be turned off on their own.
    const naming = page.getByRole('switch', { name: 'Name recordings' })
    await expect(naming).toBeChecked()
    const saved = page.waitForRequest((request) => new URL(request.url()).pathname === '/v1/settings' && request.method() !== 'GET')
    await naming.click()
    expect((await saved).postDataJSON()).toEqual({ editorial_naming: false })
    await expect(naming).not.toBeChecked()
    await expect(page.getByText('Recordings keep the stream’s own title.')).toBeVisible()
    await naming.click()
    await expect(naming).toBeChecked()
    await editor.click()
    await expect(editor).not.toBeChecked()
    await expect(page.getByText('Off: moments you pick render as picked', { exact: false })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Default model' })).toBeDisabled()
    await expect(naming).toBeDisabled()
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Find moments' }).click()
    const model = page.getByRole('combobox', { name: 'Editorial model' })
    await expect(model).toBeDisabled()
    await expect(model).toHaveText('AI editor off')

    // The first scan without the editor asks once; continuing remembers the answer.
    const link = page.getByPlaceholder('Paste a recording link…')
    await link.fill('https://www.youtube.com/watch?v=iatsOnNoLiI')
    await page.getByRole('button', { name: 'Find moments' }).click()
    const notice = page.getByRole('dialog', { name: 'Scan without the AI editor?' })
    await expect(notice).toBeVisible()
    await notice.getByRole('button', { name: 'Cancel' }).click()
    await expect(notice).toBeHidden()
    await page.getByRole('button', { name: 'Find moments' }).click()
    await notice.getByRole('button', { name: 'Find moments' }).click()
    await expect(page).toHaveURL(/\/recordings\//)
    expect(await page.evaluate(() => window.localStorage.getItem('night-studio:editor-off-scan-notice'))).toBe('seen')
    await page.goto('/settings/general')
    await editor.click()
    await expect(editor).toBeChecked()
  } finally {
    await context.close()
  }
})

test('keys are checked before saving and the secret is never shown again', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  const page = await context.newPage()
  await page.goto('/settings/system')
  const keys = page.getByRole('region', { name: 'Keys' }).getByRole('group', { name: 'Twitch' })
  await expect(keys.getByText('Not set')).toBeVisible()
  await keys.getByRole('button', { name: 'Add' }).click()
  const form = page.getByRole('form', { name: 'Twitch keys' })
  await form.getByLabel('Client ID').fill('fixtureclientid0123456789')
  await form.getByLabel('Client secret').fill('wrong-secret')
  await form.getByRole('button', { name: 'Check and save' }).click()
  await expect(form.getByText('Twitch refused this client ID and secret.')).toBeVisible()
  await expect(keys.getByText('Not set')).toBeVisible()
  await form.getByLabel('Client secret').fill('fixture-secret-value-abcd')
  await form.getByRole('button', { name: 'Check and save' }).click()
  await expect(keys.getByText('Ready', { exact: true })).toBeVisible()
  await expect(keys.getByText('•••• abcd')).toBeVisible()
  await expect(keys.getByText('fixtureclientid0123456789')).toBeVisible()
  await expect(page.locator('body')).not.toContainText('fixture-secret-value-abcd')
  await keys.getByRole('button', { name: 'Remove' }).click()
  await keys.getByRole('button', { name: 'Confirm remove' }).click()
  await expect(keys.getByText('Not set')).toBeVisible()
  await context.close()
})

test('a checked Anthropic key adds its API models to the editor picker', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  const page = await context.newPage()
  // LLM API keys live under Editorial, behind the API keys choice; Keys keeps stream provider credentials.
  await page.goto('/settings/system')
  await expect(page.getByRole('region', { name: 'Keys' }).getByRole('group', { name: 'Twitch' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Keys' }).getByRole('group', { name: 'Anthropic API' })).toHaveCount(0)
  await page.goto('/settings/general')
  await expect(page.getByRole('region', { name: 'LLM API keys' })).toHaveCount(0)
  await page.getByRole('radio', { name: 'API keys' }).click()
  const anthropic = page.getByRole('region', { name: 'LLM API keys' }).getByRole('group', { name: 'Anthropic API' })
  await expect(anthropic.getByText('billed per token')).toBeVisible()
  await anthropic.getByRole('button', { name: 'Add' }).click()
  const form = page.getByRole('form', { name: 'Anthropic API keys' })
  await form.getByLabel('API key').fill('sk-ant-fixture-key-1234')
  await form.getByRole('button', { name: 'Check and save' }).click()
  await expect(anthropic.getByText('•••• 1234')).toBeVisible()
  await page.getByRole('combobox', { name: 'Default model' }).click()
  await expect(page.getByRole('option', { name: /Claude Sonnet 5\.5 \(Anthropic API\)/ })).toBeVisible()
  await context.close()
})

test('a compatible endpoint model is chosen only after a paid test, under a monthly limit', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL })
  const page = await context.newPage()
  await page.goto('/settings/general')
  await page.getByRole('radio', { name: 'API keys' }).click()
  const endpoint = page.getByRole('region', { name: 'LLM API keys' }).getByRole('group', { name: 'OpenAI-compatible endpoint' })
  await endpoint.getByRole('button', { name: 'Add' }).click()
  const form = page.getByRole('form', { name: 'OpenAI-compatible endpoint keys' })
  await expect(form.getByLabel('API key (optional)')).not.toHaveAttribute('required', '')
  await form.getByLabel('Base URL').fill('http://localhost:11434/v1')
  await form.getByRole('button', { name: 'Check and save' }).click()
  await expect(endpoint.getByText('http://localhost:11434/v1')).toBeVisible()
  const limit = page.getByRole('form', { name: 'OpenAI-compatible endpoint monthly limit' })
  await limit.getByLabel('Monthly token limit').fill('500000')
  await limit.getByRole('button', { name: 'Save limit' }).click()
  await expect(endpoint.getByText(/limit 500,000/)).toBeVisible()
  await endpoint.getByRole('button', { name: 'Run paid test' }).click()
  await expect(endpoint.getByRole('status')).toContainText('Returned a valid editorial decision')
  await expect(endpoint.getByText(/1 call · 720 tokens/)).toBeVisible()
  await expect(endpoint.getByText('None', { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Default model' }).click()
  await expect(page.getByRole('option', { name: /llava \(OpenAI-compatible endpoint\)/ })).toBeVisible()
  await context.close()
})

test('owner automates a streamer and orders the rules that decide what records', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    if (!ownerSession) {
      await page.goto('/')
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
      ownerSession = await context.storageState()
    }
    await page.goto('/automations')
    await expect(page.getByRole('heading', { name: 'Automations', level: 1 })).toBeVisible()
    await expect(page.getByRole('switch', { name: 'Live watching' })).toBeVisible()
    await expect(page.getByText(/Nobody is watched yet/)).toBeVisible()

    // Watching a streamer is a pick from the streamers not yet watched.
    await page.getByRole('combobox', { name: 'Streamer to watch' }).click()
    await page.getByRole('combobox', { name: 'Find a streamer for streamer to watch' }).fill('fixt')
    await page.getByRole('option', { name: /Fixture creator/ }).click()
    await page.getByRole('button', { name: 'Watch', exact: true }).click()
    const channels = page.getByRole('list', { name: 'Watched streamers' }).getByRole('listitem').filter({ hasText: 'Fixture creator' })
    await expect(channels.getByText('Recording', { exact: true })).toBeVisible()
    await expect(channels.getByRole('button', { name: 'Pause clipping' })).toBeVisible()
    // An earlier test may have switched live watching on already; off, the summary says so first.
    const master = page.getByRole('switch', { name: 'Live watching' })
    if (await master.getAttribute('aria-checked') !== 'true') {
      await expect(page.getByText(/Live watching is off · 1 streamer waiting/)).toBeVisible()
      await master.click()
    }
    await expect(page.getByText(/Recording 1 stream · watching 1 streamer/)).toBeVisible()
    await channels.getByRole('button', { name: 'Pause clipping' }).click()
    await channels.getByRole('button', { name: 'Resume clipping' }).click()
    await expect(channels.getByRole('button', { name: 'Pause clipping' })).toBeVisible()
    // With no rule, the row says nothing records them and offers one.
    await expect(channels.getByText('No rule records them')).toBeVisible()

    // One click gives the starter rule.
    await page.getByRole('button', { name: 'Record every live stream' }).click()
    const everyone = page.getByRole('list', { name: 'For every watched streamer' })
    await expect(everyone.getByText('Any live stream')).toBeVisible()
    // Rules for everyone are listed once, below, rather than on every streamer.
    await expect(channels.getByText('No rule records them')).toHaveCount(0)
    await expect(channels.getByLabel('Channels: YouTube · @fixture')).toBeVisible()

    // A rule for one streamer is tried before rules for everyone.
    await page.getByRole('button', { name: 'New rule' }).click()
    let dialog = page.getByRole('dialog', { name: 'New rule' })
    await dialog.getByRole('button', { name: 'Add rule' }).click()
    await expect(dialog.getByText('Name the rule.')).toBeVisible()
    await dialog.getByLabel('Name').fill('GTA weekends')
    await dialog.getByRole('combobox', { name: 'Applies to' }).click()
    await page.getByRole('combobox', { name: 'Find a streamer for applies to' }).fill('fixt')
    await page.getByRole('option', { name: /Fixture creator/ }).click()
    await dialog.getByLabel('Playing', { exact: true }).fill('Grand Theft Auto VI')
    await dialog.getByRole('button', { name: 'Fri' }).click()
    await dialog.getByRole('button', { name: 'Sat' }).click()
    await dialog.getByRole('button', { name: 'Add rule' }).click()
    await expect(dialog).toHaveCount(0)
    const own = page.getByRole('list', { name: 'Only for Fixture creator' })
    await expect(own.getByText('Playing Grand Theft Auto VI · Fri, Sat')).toBeVisible()

    await page.getByRole('button', { name: 'New rule' }).click()
    dialog = page.getByRole('dialog', { name: 'New rule' })
    await dialog.getByLabel('Name').fill('Everything else')
    await dialog.getByRole('switch', { name: 'Record the stream' }).click()
    await dialog.getByRole('button', { name: 'Add rule' }).click()
    await expect(everyone.getByText('Watch only, don’t record')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('automations-1440.png'), fullPage: true })

    await everyone.getByRole('button', { name: 'Move Everything else up' }).click()
    await expect(everyone.getByRole('listitem').first()).toContainText('Everything else')
    await own.getByRole('button', { name: 'Delete GTA weekends' }).click()
    await own.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(own).toHaveCount(0)

    await page.setViewportSize({ width: 390, height: 844 })
    await channels.getByRole('button', { name: 'Stop recording' }).click()
    await channels.getByRole('button', { name: 'Watch again' }).click()
    await expect(channels.getByText('Recording', { exact: true })).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('automations-390.png'), fullPage: true })
  } finally {
    await context.close()
  }
})

test('automations keeps channel controls reachable at desktop and narrow widths', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    if (!ownerSession) {
      await page.goto('/')
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
      ownerSession = await context.storageState()
    }

    const longName = 'AleksandraWiśniewskaKowalczyk'.repeat(7).slice(0, 200)
    const youtubeStream = 'https://www.youtube.com/watch?v=CurrentLive'
    const twitchStream = 'https://www.twitch.tv/fixture'
    await context.route(youtubeStream, (route) => route.fulfill({ body: 'Live broadcast fixture' }))
    const profiles = [
      { id: 'multi', name: 'Multi-platform creator', channel_count: 2 },
      { id: 'waiting', name: 'Waiting creator', channel_count: 1 },
      { id: 'offline', name: longName, channel_count: 1 },
      { id: 'short', name: 'J', channel_count: 1 },
    ]
    const eligible = Array.from({ length: 40 }, (_, index) => ({
      id: `available-${index + 1}`, name: `Available creator ${index + 1}`, channel_count: 1,
    }))
    await page.route('**/v1/streamers', async (route) => {
      const response = await route.fetch()
      const [profile] = await response.json()
      await route.fulfill({ json: [...profiles, ...eligible].map((item) => ({ ...profile, avatar_url: null, ...item })) })
    })
    await page.route('**/v1/automations', (route) => route.fulfill({
      json: {
        profiles: Object.fromEntries(profiles.map(({ id }) => [id, true])),
        rules: [{ id: 'rule-all', name: 'Record every live stream', profile_id: null, position: 1, enabled: true,
          version: 1, updated_at: '2026-11-29T00:00:00Z', conditions: {}, actions: {} }],
      },
    }))
    await page.route('**/v1/watches', async (route) => {
      const response = await route.fetch()
      const [watch] = await response.json()
      const channel = (id: string, profile_id: string, provider: string, observed_state: string, enabled = true) => ({
        ...watch, id, profile_id, provider, observed_state, enabled, channel_id: '@fixture', stale: false,
        original_url: 'https://www.youtube.com/watch?v=EarlierLive',
        observation: observed_state === 'live'
          ? { ...watch.observation, original_url: provider === 'youtube' ? youtubeStream : twitchStream }
          : null,
      })
      await route.fulfill({ json: [
        channel('watch-one', 'multi', 'youtube', 'live'),
        channel('watch-two', 'multi', 'twitch', 'live', false),
        channel('watch-waiting', 'waiting', 'twitch', 'live'),
        channel('watch-offline', 'offline', 'youtube', 'offline'),
        channel('watch-short', 'short', 'twitch', 'live'),
      ] })
    })
    await page.route('**/v1/live/status', async (route) => {
      const response = await route.fetch()
      const status = await response.json()
      const [session] = status.sessions
      const recording = { ...session, state: 'recording', automation: { rule_id: 'rule-all', version: 1, name: 'Record every live stream' } }
      await route.fulfill({ json: { ...status, sessions: [
        recording,
        { ...recording, id: 'session-waiting', watch_id: 'watch-waiting', state: 'pending' },
      ] } })
    })

    await page.goto('/automations')
    const rows = page.getByRole('list', { name: 'Watched streamers' }).locator(':scope > li')
    await expect(rows).toHaveCount(profiles.length)
    const row = rows.first()
    const profile = row.getByRole('link', { name: 'Multi-platform creator', exact: true })
    const recording = row.getByText('Recording', { exact: true }).filter({ visible: true })
    await expect(recording).toBeVisible()
    const identityBox = await profile.boundingBox()
    const statusBox = await recording.boundingBox()
    expect(statusBox!.x).toBeGreaterThan(identityBox!.x + identityBox!.width)
    expect(Math.abs(statusBox!.y - identityBox!.y)).toBeLessThan(24)
    const stream = row.getByRole('link', { name: 'Open stream for Multi-platform creator on YouTube' })
    await expect(stream).toHaveAttribute('href', youtubeStream)
    const [streamTab] = await Promise.all([page.waitForEvent('popup'), stream.click()])
    await expect(streamTab).toHaveURL(youtubeStream)
    await streamTab.close()
    await expect(page.getByRole('link', { name: 'Open stream for Waiting creator on Twitch' })).toHaveAttribute('href', twitchStream)
    await expect(page.getByRole('link', { name: 'Open stream for J on Twitch' })).toHaveAttribute('href', twitchStream)
    await expect(rows.filter({ hasText: longName }).getByRole('link', { name: /Open stream/ })).toHaveCount(0)
    await page.screenshot({ path: test.info().outputPath('automations-desktop.png'), fullPage: true })

    const picker = page.getByRole('combobox', { name: 'Streamer to watch' })
    await picker.click()
    const search = page.getByRole('combobox', { name: 'Find a streamer for streamer to watch' })
    await expect(page.getByRole('option')).toHaveCount(eligible.length)
    await search.fill('Multi-platform')
    await expect(page.getByText('No streamer matches')).toBeVisible()
    await search.fill('creator 40')
    await expect(page.getByRole('option')).toHaveCount(1)
    await search.press('Enter')
    await expect(picker).toContainText('Available creator 40')

    await page.setViewportSize({ width: 320, height: 740 })
    const channels = row.getByRole('list', { name: 'Multi-platform creator’s channels' })
    await expect(channels).toBeHidden()
    await row.getByRole('button', { name: '2 channels' }).click()
    await expect(channels.getByRole('link', { name: 'Open stream for Multi-platform creator on YouTube' })).toHaveAttribute('href', youtubeStream)
    await expect(channels.getByRole('link', { name: 'Open stream for Multi-platform creator on Twitch' })).toHaveCount(0)
    await expect(channels.getByRole('button', { name: 'Pause clipping' })).toBeVisible()
    await expect(channels.getByRole('button', { name: 'Watch again' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await page.screenshot({ path: test.info().outputPath('automations-mobile.png'), fullPage: true })

    await page.getByRole('button', { name: 'New rule' }).click()
    const dialog = page.getByRole('dialog', { name: 'New rule' })
    await expect(dialog.getByRole('button', { name: 'Add rule' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Add rule' }).scrollIntoViewIfNeeded()
    await expect(dialog.getByRole('button', { name: 'Add rule' })).toBeInViewport()
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
  } finally {
    await context.close()
  }
})

test('owner adds a streamer from a channel link', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ storageState: ownerSession, baseURL, viewport: { width: 1440, height: 1000 } })
  try {
    const page = await context.newPage()
    if (!ownerSession) {
      await page.goto('/')
      await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
    }
    await page.goto('/streamers')
    await page.getByRole('button', { name: 'Add streamer' }).click()
    const dialog = page.getByRole('dialog', { name: 'Add streamer' })
    await dialog.getByRole('button', { name: 'Add streamer' }).click()
    await expect(dialog.getByText('Paste a channel link.')).toBeVisible()
    // A channel that already has a streamer says whose it is.
    await dialog.getByLabel('Channel link').fill('https://www.twitch.tv/fixture')
    await dialog.getByRole('button', { name: 'Add streamer' }).click()
    await expect(dialog.getByText(/already belongs to Fixture creator/)).toBeVisible()
    await dialog.getByLabel('Channel link').fill('https://www.twitch.tv/newcreator')
    await dialog.getByLabel('Name').fill('New Creator')
    await dialog.getByRole('button', { name: 'Add streamer' }).click()
    await expect(page).toHaveURL(/\/streamers\/streamer-added$/)
    await expect(page.getByRole('heading', { name: 'New Creator' })).toBeVisible()
    await page.goto('/streamers')
    await expect(page.getByRole('link', { name: /New Creator/ })).toBeVisible()
  } finally {
    await context.close()
  }
})
