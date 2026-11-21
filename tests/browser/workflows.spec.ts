import { expect, test } from '@playwright/test'

test('owner finds moments in a recording, picks them and reviews the resulting clip', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  expect((await request.get('/v1/clips')).status()).toBe(401)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'ClipFarm Night Studio' })).toBeVisible()
  await page.getByLabel('Sign-in code').fill('clipfarmTestCode0123456789abcdef')
  await page.getByRole('button', { name: 'Sign in' }).click()

  // Only the core loop is in the navigation.
  const navigation = page.getByRole('navigation', { name: 'Workspace' })
  await expect(navigation.getByRole('link')).toHaveText(['Find moments', 'Clips', 'Settings'])
  await expect(page.getByRole('heading', { name: 'Find moments' })).toBeVisible()
  await expect(page.getByText('No recordings yet.', { exact: false })).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(9, 9, 11)')

  await page.getByLabel('Recording link').fill('https://youtu.be/iatsOnNoLiI')
  await expect(page.getByLabel('Editorial model')).toHaveValue('gpt-5.6-sol')
  await page.getByLabel('Editorial model').selectOption('gpt-5.6-terra')
  await page.getByRole('button', { name: 'Find moments' }).click()
  await expect(page).toHaveURL(/\/recordings\/recording-one$/)
  await expect(page.getByText('Partial coverage', { exact: false })).toBeVisible()
  await expect(page.getByText('Not scanned 00:01:00 to 00:01:30', { exact: false })).toBeVisible()
  await expect(page.getByText('+12.4 dB')).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByRole('button', { name: 'Create 2 clips' }).click()
  await expect(page.getByText('Could not queue this moment. Select it again.')).toBeVisible()
  await expect(page.getByText('Waiting for queue capacity')).toBeVisible()
  await expect(page.getByText('Clip ready', { exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('1 picked · 1 clip ready')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)

  await page.getByRole('link', { name: 'Watch and review' }).click()
  await expect(page).toHaveURL(/\/clips\/sample-run$/)
  await page.locator('video').evaluate((element) => { (element as HTMLVideoElement).currentTime = 3 })
  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return video && !video.seeking && video.readyState >= 2 && video.currentTime >= 2.9
  })
  const approve = page.getByRole('button', { name: 'Approve', exact: true })
  await approve.click()
  await expect(page.getByText('The opened revision is older than the current render.')).toBeVisible()
  await expect(approve).toBeDisabled()
  await page.getByRole('button', { name: 'Open current revision' }).click()
  await page.getByRole('button', { name: 'Request changes' }).click()
  await expect(page.getByText('Decision saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Request changes · Revision 2')).toBeVisible()

  const ranged = await page.context().request.get(`/v1/artifacts/${'b'.repeat(64)}`, { headers: { Range: 'bytes=0-1023' } })
  expect(ranged.status()).toBe(206)
  expect(ranged.headers()['content-range']).toMatch(/^bytes /)

  await page.getByRole('link', { name: 'Back to recording' }).click()
  await expect(page).toHaveURL(/\/recordings\/recording-one$/)
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  await expect(page.getByLabel('Editorial model')).toHaveValue('gpt-5.6-terra')
  await expect(page.getByRole('link', { name: /Fixture recording/ })).toBeVisible()

  await navigation.getByRole('link', { name: 'Clips' }).click()
  await expect(page.getByRole('heading', { name: 'Clips' })).toBeVisible()
  await page.getByRole('heading', { name: 'Fixture still' }).scrollIntoViewIfNeeded()
  await expect(page.getByText('Still', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Find a loaded clip' }).fill('missing clip')
  await expect(page.getByText('No loaded clips match your filters.')).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 900 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440)

  await navigation.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByText('127.0.0.1:5432/clipfarm')).toBeVisible()
  await page.getByLabel('Moments kept per recording').fill('35')
  await page.getByLabel('Default model').selectOption('gpt-5.6-luna')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.getByText('Settings saved.')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Moments kept per recording')).toHaveValue('35')
  await page.evaluate(() => localStorage.removeItem('clipfarm.model'))
  await navigation.getByRole('link', { name: 'Find moments' }).click()
  await expect(page.getByLabel('Editorial model')).toHaveValue('gpt-5.6-luna')

  const crossOrigin = await page.context().request.post('/v1/scans/recording-one/picks', {
    headers: { Origin: 'https://other.example' }, data: { candidate_ids: [1] },
  })
  expect(crossOrigin.status()).toBe(403)
})
