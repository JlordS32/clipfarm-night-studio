# Night Studio test gaps

Survey of 25 November 2026. Night Studio has 27 unit tests (`tests/contracts.test.ts`, `tests/layout-geometry.test.ts`, `tests/edge-cases.test.ts`) and 11 browser workflows. No coverage tool is installed, so this maps the modules that hold decisions against what the unit tests import. Browser workflows walk the main journeys but stop at the first failure and are slow, so logic that decides what the owner sees, or what reaches the backend, deserves fast unit tests too. All gaps below were covered the same day; see [Resolution](#resolution).

Priority: **critical** guards the owner token or what reaches the backend; **high** decides what the owner sees about their work; **medium** is supporting logic.

| Priority | Area | What is not tested | Where | Tests to add |
|---|---|---|---|---|
| Critical | API gateway | The route allow-list and method rules that decide which `/v1` requests are forwarded with the owner token, and that everything else is refused | `server/gateway.ts` (`gateway`) | Table test over allowed and refused method and path pairs, including path traversal, encoded slashes, `/v1` itself and unknown routes; assert the token header is added only to allowed requests |
| Critical | Owner sign-in | The sign-in code check, the session cookie, and `destination`, the redirect allow-list after sign-in | `server/owner-session.ts` (`ownerSession`, `destination`, `newSignInCode`) | Wrong and right codes, cookie flags, expiry, and redirects to supported pages only (no external or protocol-relative URLs) |
| Critical | Release server | Static file serving: paths outside `dist`, unknown types, cache headers per path | `server/night-studio-server.ts` (`serveStatic`) | Requests for `/../`, unknown extensions, `/assets/` files and `index.html`; assert 404s and `Cache-Control` |
| High | Moment status | `production`: the label, tone and actions for every pick state, including deleted jobs and clips and editor verdicts | `src/features/recordings/presentation.ts` | One case per run state and disposition |
| High | Moment ordering and scan labels | `orderMoments` (by score or time, stable when scores tie), `scanStatusLabel`, `isRanking`, `signalsAgree` | `src/features/recordings/presentation.ts` | Table tests for each scan state and for ties |
| High | Signal readings | `relativeScore`, `momentReason`, `reading`, `topShare`: the score out of 100 and the "why this moment" text | `src/features/recordings/signal-readings.ts` | Fused and audio-only moments, missing signals, a best score of zero |
| High | Change stream | `parseFrame` and `affectedKeys`: which cached views each change refreshes, and multi-line `data` | `src/shared/change-stream.ts` | Frames split across chunks, every change kind mapped to its keys |
| High | Clip review state | `clipStatus`, `reviewGroup`, `revisionNumber`: approved, rejected, changes requested and needs review | `src/features/clips/presentation.ts` | One case per review outcome and revision |
| Medium | Safe external links | `externalUrl` only lets http and https links through; `youtubeVideoId` and `embedUrl` build the player address | `src/shared/presentation.ts`, `src/features/recordings/presentation.ts` | Refuse `javascript:` and malformed URLs; parse watch, short and live YouTube URLs |
| Medium | Layout preferences | `clipLayoutPreference` and `customLayoutValue` parsing, including deleted custom layouts | `src/shared/clip-layout.ts` | Built-in names, `custom:<uuid>`, malformed values |
| Medium | Work badges | Counting clips to review and retryable jobs for the navigation | `src/features/workspace/use-work-badges.ts` (`badge`) | Extract the counting into a pure function and test it |
| Medium | Platforms | `platformOf` and `youtubeThumbnail` for recording cards | `src/shared/platform.ts` | YouTube, Twitch and unknown hosts |

## Deliberately out of scope

| Module | Why it is left |
|---|---|
| Page and panel components (`*-page.tsx`, panels, dialogs) | Covered by the browser workflows; their logic should move into the pure modules above rather than be tested through rendering |
| `src/components/ui/*` | Generated shadcn and Radix wrappers |
| `src/shared/media-player.tsx` | Thin wrapper over Vidstack, exercised by the clip review workflow |
| Query definitions in `*/api.ts` | Their response schemas are covered by `tests/contracts.test.ts`; the fetch calls are thin |

## Resolution

Covered 25 November 2026. Unit tests now number 55.

- `tests/server.test.ts`: the gateway allow-list, origin, site and host checks, commands switched off and missing tokens; owner sign-in, the single-use code, cookie flags and the redirect allow-list; static files, cache headers and refused paths. Static serving now takes its folder (`staticFiles`) so it can be tested.
- `tests/logic.test.ts`: moment status, ordering and scan labels, embedded player addresses, signal readings and reasons, clip review state, navigation badges (now the pure `workBadges`), change stream frames and keys, safe external links, formatting, platforms and layout preferences.
- Found and fixed while testing: `platformOf` treated look-alike hosts such as `notyoutube.com` as YouTube; it now matches the host or a real subdomain.
