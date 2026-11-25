# Night Studio edge cases and potential bugs

Audit of 25 November 2026, from reading the code, running the browser tests and screenshots taken during development. All eight findings were fixed the same day in `2731111`; see [Resolution](#resolution). Severity is the expected effect on the owner: **high** blocks a task, **medium** misleads or wastes work, **low** is confusing or cosmetic. The backend's report is `docs/edge-case-audit.md` in the ClipFarm repository.

| # | Severity | Finding | Where | Suggested fix |
|---|---|---|---|---|
| 1 | High | **The layout editor's exact preview never shows in the release server.** The server's Content-Security-Policy allows images from `'self'`, `data:` and YouTube only, but the editor shows the rendered PNG through a `blob:` URL, so the browser blocks it and the dialog says "Couldn't display the rendered preview". This is why the e2e test "owner designs a custom layout and makes it the workspace default" fails on a clean HEAD. The Vite dev server sends no CSP, so it works there. | `server/night-studio-server.ts` (CSP), `src/features/layouts/layout-editor-page.tsx:120,336` | Add `blob:` to `img-src`, or show the preview as a `data:` URL. |
| 2 | Medium | **An open tab breaks after a new build.** Pages load lazily from content-hashed chunks. A tab opened before a rebuild still references the old chunk names; the next navigation (or the idle preload) asks for a file that no longer exists and the page shows an error. | `src/App.tsx` (`pageLoaders`) | Listen for Vite's `vite:preloadError` and reload once, keeping the current URL. |
| 3 | Medium | **"Busy, try again" answers look like failures.** The API now returns 429 with `Retry-After` when two previews are already rendering or eight event streams are open. The layout editor shows a generic failure, and the change stream treats it like an outage ("Live updates interrupted"). | `src/features/layouts/*`, `src/shared/change-stream.ts` | Treat 429 as busy: wait for `Retry-After` and retry quietly; for the stream, keep polling without the outage notice. |
| 4 | Medium | **Account and quota banners can lag up to a minute.** Views the change stream covers now poll every 60 seconds while it is connected. A quota that resets at a set time produces no change event, so the banner keeps saying "out of quota" until the next poll. | `src/features/runs/api.ts` (`accountQuery`) | Poll the account status at the old 5-second pace, or schedule a refetch at `reset_at`. |
| 5 | Low | **The moments list is unbounded on phones.** On desktop the list scrolls inside its panel; on a phone a recording with many moments pushes Clip settings and Clips from this recording far down the page. | `src/features/recordings/recording-page.tsx` (Moments) | Cap the list height on small screens too, or show the first ten with "Show all". |
| 6 | Low | **Clips from this recording reorder as pages load.** Rows are sorted by moment time among the clips loaded so far; "Show all" and "Load more clips" can insert earlier moments above rows the owner was reading. | `src/features/clips/recording-clips.tsx` | Fetch every clip of the recording (they are few) or sort on the server by moment time. |
| 7 | Low | **A ninth tab loses live updates.** Each tab opens its own change stream and the API allows eight per process; extra tabs fall back to 5-second polling with the interruption notice. | `src/shared/change-stream.ts` | Share one stream across tabs with a `BroadcastChannel`, or accept and hide the notice for 429. |
| 8 | Low | **Idle preloading downloads every page.** After the first screen, the code for all pages (about 400 kB) downloads in the background, including on a metered connection. | `src/App.tsx` | Skip preloading when `navigator.connection.saveData` is set. |

## Checked and fine

- Route splitting: the first load is the shell and the current page; the video player loads only with pages that play video.
- A page whose code has loaded renders without suspending, so navigation never shows the previous page while code downloads.
- Hashed assets are cached for a year and `index.html` revalidates; fonts are WOFF2.
- Deleted jobs and clips show red pills on the moment, and skipped moments show the editor's reason.

## Resolution

Fixed 25 November 2026 in `2731111`. Unit tests are in `tests/edge-cases.test.ts` unless noted.

| # | Fix |
|---|---|
| 1 | `img-src` allows `blob:`; the custom layout e2e test passes again |
| 2 | `vite:preloadError` reloads the tab once per 10 seconds (`src/shared/stale-build.ts`) |
| 3 | `ApiError` carries `Retry-After`; the exact preview retries 429 up to three times |
| 4 | The account view refreshes one second after the earliest quota reset |
| 5 | The moments list scrolls inside its panel on phones (browser test "a long moments list scrolls inside its panel on a phone") |
| 6 | Every page of a recording's clips loads before they are ordered by moment |
| 7 | A 429 change stream polls quietly and retries after 30 seconds, without the outage notice |
| 8 | Idle preloading is skipped when the browser asks to save data |
