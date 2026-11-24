# ClipFarm frontend design

Carbon is ClipFarm's dark workspace for finding moments in a recording and reviewing the resulting clips. Recording names, candidate windows, job states and revision details come from the backend. Empty collections have explicit empty states.

## Direction

| | |
| --- | --- |
| Product | An owner's tool for turning long streamer recordings into reviewed vertical clips |
| Character | Nocturnal, exact, editorial |
| World | A late-night edit bay: timelines, scrub heads, render bars |
| Moments | The recording player with its heat-mapped moment timeline, the recording figures and the clip posters. These carry the color; the chrome stays graphite |
| Signature | The moment timeline: marks on a graphite track that select what plays |

The chrome stays quiet so the footage and the moments read first. Color appears in media, in the one accent, and in status dots that carry meaning.

## Workspace

The desktop sidebar links to **Find moments**, **Recordings**, **Clips**, **Clip jobs**, **Activity** and **Settings**. **Clips** counts rendered clips ready for review. **Clip jobs** counts queued, running and retryable jobs. The badges use the loaded list pages and show a plus when older pages remain. Quick access opens the two most recent recordings when available. On narrow screens the destinations move to a top row that scrolls sideways, and content stacks vertically. The top bar names the current page and links to the parent list from details.

**Search workspace** opens with Ctrl+K or Command+K as a shadcn `CommandDialog` (cmdk). It fuzzy-matches page names and loaded recording and clip titles, grouped as Pages, Recordings and Clips. Load more recordings or clips inside the dialog to extend the search. Arrow keys move the selection, Enter opens it, and Escape closes the dialog. [Workspace shell](../src/features/workspace/shell.tsx)

## Components

The interface is built from [shadcn/ui](https://ui.shadcn.com) components (new-york style) copied into `src/components/ui`, so they are owned code restyled to Carbon rather than a dependency to fight. `components.json` records the setup; add a new one with `npx shadcn@latest add <name>` and move the files into `src/components/ui` if the CLI places them under a literal `@/` folder (it does not read the TypeScript 7 path alias).

| Need | Component |
| --- | --- |
| Actions | `Button`: `default` is the lime primary action, `outline` the bordered secondary; links take the look with `asChild` |
| Text and numbers | `Input`, `Textarea` |
| Choices | `Select` through the shared wrapper, `Checkbox`, `Switch` |
| Overlays | `Dialog`, `Command` (workspace search), `Tooltip` |
| Status | `Badge` (scan state), `Progress` (scan coverage), Sonner toasts |
| Disclosure | `Collapsible` (technical checks, watch tuning) |
| Video | `VideoPlayer` (`src/shared/media-player.tsx`): [Vidstack](https://vidstack.io) with its default video layout, themed by `.media-carbon` (lime progress and focus, graphite menus and tooltips, DM Sans, 8px radius). It plays clip renders (9:16), the trim editor's source preview and YouTube moments bounded to the moment; Twitch VODs keep Twitch's embed because Vidstack has no Twitch provider. Clip-card thumbnails stay as muted native previews. |

Carbon-specific pieces stay custom because shadcn has no equivalent: the moment timeline, player, clip posters, recording figures, moments list, clip rows, activity feed and scan composer.

Token names follow shadcn so its components theme themselves (`src/index.css`): `primary` is the lime accent, `accent`, `muted` and `secondary` are the neutral `#242428` surface, `muted-foreground` is secondary text, `destructive` is the error red, and `border`, `input`, `card` and `popover` map to the graphite ramp. Never use `bg-accent` for lime; it is the neutral hover surface. Nothing at rest casts a shadow; only floating panels (dropdowns, dialogs, toasts) do.

## Color

| Role | Value |
| --- | --- |
| Canvas | `#0D0D0F` |
| Panel | `#171719` |
| Divider | `#2B2B30` |
| Primary text | `#FAFAFA` |
| Accent (electric lime, like a scrub head) | `#C6F432`, hover `#B4E01F`, text on it `#0D0D0F` |
| Secondary text | `#A1A1AA` |
| Live, approved, ready | `#4CC38A` |
| Waiting, needs review, not running | `#D9A441` |
| In progress | `#7AA2D6` |
| Error | `#EF6F73` |

- Surfaces, borders and text come from the graphite ramp; borders use the divider or `#52525B` on hover.
- The accent marks only: the primary action (one lime button per view, dark text); current and selected states (the current nav tab, the selected moment row and timeline mark, the selected clip row, the chosen dropdown option and an open dropdown's border), shown as lime text or a 2px lime edge on a 10% lime tint; the clips-ready figure when above zero; and checkboxes.
- Dropdowns use the shared `Select` wrapper (`src/shared/select.tsx`) over shadcn Select, never a native `<select>`: a 40px trigger matching inputs (28px compact in the scan composer), a raised panel list that flips to stay on screen, each option with an optional muted hint line, and a lime check on the chosen option.
- Timeline heat: each moment mark mixes 25% to 90% accent into graphite by its audio strength relative to the recording, so loud moments read first.
- Status colors only mark meaning and always sit next to a text label. No gradients, glows or colored shadows.
- Scan progress is a 4px graphite track with an ink fill, like a render bar (shadcn Progress).

## Type

- DM Sans for the interface, with system fallbacks and tabular numerals; a mono for durations and counts.
- Two weights: 400 for text and 500 for titles, headings and emphasis. Hierarchy comes from size and color, not weight.
- Sentence case everywhere. Backend codes like `coverage_gaps` render as `Coverage gaps`, never CSS title case.
- No negative letter spacing below 16px; page titles use at most `-0.01em`.

## Figures and posters

- The recording header shows three figures, Moments found, Picked and Clips ready, at 28px weight 500 with tabular numerals (24px on phones).
- Recent clips on the dashboard show up to nine vertical 9:16 posters in a three-column grid (two on phones), with the status dot and title below. Media covers the frame.

## Banners

- **Not running** (amber) when no scanner or worker heartbeat is live.
- **Editorial account** (red) when the model account is out of quota, needs sign-in or is blocked while editing is on: it says why, the recorded reason and expected reset, and offers **Resume**, disabled while model calls are still running. Both sit under the top bar on every page.

## Errors

- **Inside the block that failed, never a full-page takeover.** `QueryError` (`src/shared/feedback.tsx`) names what failed ("Couldn't load clip jobs."), explains it in owner terms with the next step, offers **Retry** (spinning while it retries), and hides the request (`HTTP 404 · GET /v1/clips/…`) behind **Details**. A failed refresh over data already on screen keeps the data and says how old it is.
- **Messages come from one place.** `explainError` (`src/shared/api.ts`) maps no response and 502/504 to "backend not responding", 401 to the token, 404 to "not found" with the stale-backend hint, 405 to the read-only dev server, 409/422/503 to the backend's own `detail` sentence when it sends one, other 5xx to "check the clipfarm start terminal", and an unreadable response to an app/backend version mismatch.
- **Commands and validation** use `CommandError` and `FieldError` beside the control: red only on the small icon, the reason in ink, the hint muted. Every failed read or command also raises an error toast (summary plus hint, 9s) from the query and mutation caches (`src/shared/query-client.ts`); the same failure repeats at most once a minute, so a polled endpoint that keeps failing does not spam. Work that explains its own failure opts out with `meta: { silentErrors: true }`: the readiness poll (the banner covers it) and commands with a more specific toast (delete, job retry or cancel, account resume).
- **Backend banner.** `/health/ready` is polled; a 503 says the schema does not match the running code (run `clipfarm migrate`, then restart `clipfarm start`), and no response says the backend is down. The process banner hides while it shows.
- **Crashes and dead links.** A route-keyed error boundary replaces only the page area with "This page hit a problem", the message, **Reload page** and **Back to Find moments**; unknown addresses get a **Page not found** page. Counts and figures show nothing rather than a false zero while their data is missing.

## Deletion

Recordings (when not scanning), finished clip jobs and clips have a **Delete** action. A confirmation names the item and says what goes and what stays; nothing is sent before it. The result toast reports freed space, or that files still in use are freed later by `clipfarm cleanup --apply`. A 409 means the work must finish or be cancelled first.

## Live updates

`useChangeStream()` (`src/shared/change-stream.ts`) follows the backend's `/v1/events/stream` with an authenticated streaming fetch through the gateway. Change frames are batched for 250ms and refresh the affected views (scans, jobs, clips, edits, storage, quality, settings, account, activity). It resumes with the last SSE id, drops the cursor and refreshes everything when the server's cursor is behind it (a reset database), and retries with backoff. Polling stays as the fallback.

## Notifications

- Every notice is a [Sonner](https://sonner.emilkowal.ski) toast sent through `useToast()` (`src/shared/use-toast.ts`), which keeps one call shape: text, tone (success, info or error) and an optional in-app link. The `Toaster` sits bottom right, shows at most four, has a close button, and is a graphite panel whose tone shows only in the icon colour (green, blue, red). Success clears after 4s, info 6s, errors 9s; hovering pauses them.
- The owner's own actions toast where they happen: settings saved, scan queued, clips queued, a time range queued, scan stopped, recording renamed, clip reviewed, clip job requeued or cancelled, editorial account resumed.
- Background outcomes toast from the activity feed (`EventToasts`): a scan finishing or failing, a clip ready for review, a clip job failing, and editorial account changes. Events already present on load stay silent.
- Errors tied to one field or form also stay inline beside it, so the reason is still there after the toast clears.

## Spacing and shape

- Every margin, padding and gap is a multiple of 4. Sidebar 200px wide, top bar 56px, page padding 40px top.
- Radii by size: 4 for small marks and tracks, 6 for nav rows, inputs and small buttons, 8 for cards, panels and the scan composer.
- Keyboard focus uses a visible neutral outline. Hover is a color or surface step, never a scale.

## Screens

| Screen | Primary interaction |
| --- | --- |
| Find moments | Paste a recording link, optionally name it, and choose an editorial model. The form remembers this browser's last model and falls back to the configured default. **How it is going** shows pick rate, approval rate and clips per recording with the counts behind each ("Not yet" when a rate has no denominator). Recent recordings, clip previews and activity link back to the owner's work. |
| Recordings | Open a scan from the newest-first list. Each row shows the recording name or creator, provider, duration when available, date, scan status and moment count. A YouTube thumbnail opens the recording workspace. **Original video** opens the source separately. Active scans show progress when the scan limit is known. **Load more** reaches older scans. |
| Recording | Inspect coverage and gaps, then choose a candidate from the timeline or moments list. Set **Recording clip layout** to override the workspace default for upcoming renders. Check the moments to produce and follow their queue states to review or job details. The player uses YouTube start and end bounds or a Twitch start offset. |
| Clips | Filter loaded clips by **To review**, **Approved**, **Rejected** or **All**, or search by title, revision ID or run ID. On desktop, the queue scrolls independently beside the preview and review controls. **Load more** sits below the list when more clips are available. Use **J** and **K** to move through the list and **A**, **R** and **C** to approve, reject or request changes. A decision in **To review** advances the queue. A decided clip shows its status and a **Change decision** action. **Delete clip** is available under **More clip actions**. On narrow screens, selecting a clip opens its dedicated view. Older **Review** links redirect to **To review**. |
| Clip review | Play the render, download it or open the original source. The review panel starts with owner decisions, then revision controls, editorial reasoning and assessment. Technical checks and **Review history** expand on demand. **Request changes** opens the edit form for trim, layout, post caption, timed captions and notes. Submitting saves feedback and queues a re-render with the changed fields. The current version stays playable while the new one renders. In **Review history**, **Edit requests** lists each request and opens published revisions for review. **Compare revisions** opens a dialog where you can select and play any two versions, side by side on desktop and stacked on narrow screens. **Delete clip** removes its rendered versions after confirmation. |
| Clip jobs | Jobs appear by state with the loaded counts, status, requested range and created time. For picked jobs, the saved recording name opens job details, **Recording** opens the scan, and **Open source** opens the original video at the picked moment. The audio rise is the detector's peak in dB above the recording's rolling baseline. A direct import uses its creator or source hostname and links to the original video. **Clip a time range** queues one clip without a scan. `/runs` redirects here. |
| Clip job | Inspect the job's source range, disposition and recorded stages. Retry or cancel depending on the job state. |
| Activity | The backend's event history, newest first and paged. **By recording** (default) groups events under the recording they came from, with each clip job nested beneath it, and gives standalone clip jobs and workspace events their own cards; **Timeline** is the flat list. Every event carries a colour-coded category chip (Recording blue, Clip job teal, Review lime, Problem red, Deletion grey, Workspace amber); filter chips with counts narrow the view, and routine bookkeeping (worker pickups, model reservations, lease recovery) appears on request. The dashboard feed links here. |
| Settings | Each settings section has its own URL and displays only its controls. The desktop sidebar nests **Clip layout** and **Worker limits** under **Clip production**, and the links wrap above the selected page on narrow screens. Older settings anchors redirect to their corresponding pages. **Default clip layout** applies to upcoming automated renders and can be overridden on a recording. Switches and dropdowns save on change. Numbers save after a typing pause or on leaving the field. **Storage** shows artifact use and **Environment** shows read-only configuration. |

The Editorial accounts rows use the Codex and Claude marks for provider identification. The marks are sourced from [Lobe Icons](https://github.com/lobehub/lobe-icons) and belong to their respective owners.

Clip previews load private media from the same-origin artifact endpoint as they approach the viewport. The preview preserves the full frame. Video duration comes from render metadata or the decoded file. **Still** identifies a successfully decoded image, and **Preview unavailable** identifies media the browser cannot render. Revision labels are one-based in the interface. Review commands carry the backend's exact revision ID. [Shared theme](../src/index.css) · [Carbon layout](../src/features/workspace/carbon.css) · [Clip previews](../src/features/clips/clip-card.tsx) · [Browser workflow coverage](../tests/browser/workflows.spec.ts)

The polish pass followed the unslop method by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0.
