# ClipFarm frontend design

Night Studio is a local media workspace focused on one loop: find moments in a recording, pick them, and review the clips made from the picks. Navigation has three entries: **Find moments**, **Clips** and **Settings**. Its styling uses the restrained surfaces and dense, legible controls of a desktop media tool.

## Color and typography

| Role | Color |
| --- | --- |
| Canvas | `#09090B` |
| Panels and clip cards | `#141416` |
| One-pixel borders | `#222225` |
| Hovered card border | `#52525B` |
| Primary action | White with `#09090B` text and `#E4E4E7` hover |
| Recording and approved | Emerald `#10B981` |
| Waiting on quota and needs review | Amber `#F59E0B` |
| Assessing and running | Blue `#3B82F6` |

Use semantic color on compact status markers. Each marker has an adjacent text label. The interface uses Segoe UI Variable where available, with a system fallback. Time, duration, count, and run references use tabular numerals. Keep technical labels and secondary copy muted but legible.

## Core layout

- **Find moments (home).** A link field, an editorial model dropdown (Sol, Terra, Luna, Astra from the verified Codex catalog; remembers this browser's last choice, otherwise the default model from Settings), and the list of recordings with their scan state and moment count.
- **Recording.** Scan state, progress (hidden once a scan fully completes), coverage gaps and a link to the original. On wide screens an embedded player sits on the left (sticky) and the moments list on the right; on narrow screens the player stacks above the list. Clicking a moment plays its exact window in the player (YouTube start and end; Twitch start only), and the release server's CSP allows only the YouTube no-cookie and Twitch player frames. **Select all** and **Create N clips** sit above the list. Each moment row shows its original timestamps, audio strength and the detector's reason. Picked moments show their production status in plain words (queued, in production, paused, clip ready, editor skipped, editor unsure) with **Watch and review** once a clip exists.
- **Clip.** Native playback with exact-revision review controls and a link back to the recording the clip came from.
- **Clips.** The library of every rendered clip, with filters and search scoped to loaded clips.
- **Settings.** Operational settings saved in the backend database (editorial on/off, default model, moments kept per recording, concurrent scans, media slots) and a read-only environment summary from the backend's `.env`. Saving sends only changed fields; changes apply to the next scan or clip job.

The earlier Overview dashboard, Runs list and Sources pages are out of navigation for now; their feature modules remain for later use. Run details stay reachable from a moment's **Details** link.

## Media and interaction

The renderer exposes private MP4 artifacts. Load thumbnails from the existing same-origin media route as cards approach the viewport. Keep video paused and muted. Use render metadata or decoded video duration for the play badge. Use **Still** only when an actual image decodes, and show **Preview unavailable** when neither format succeeds. The current backend supplies MP4s. A still fixture exercises the image path.

Show one-based revision labels to the owner and keep the database revision ID for exact-revision review commands. Card revision metadata comes from clip detail and is cached by revision. Preserve the full frame in the card preview so vertical exports keep their framing.

Keep controls keyboard-accessible with a visible neutral focus outline. Use native links for navigation and native media controls on the clip inspector. Keep status and error copy available as text.

Shared Tailwind tokens and focus styles live in [src/index.css](../src/index.css). Browser coverage walks the core loop: scan submission, picking with waiting and failed picks, clip review, the clip library and responsive layout. [Core workflow test](../tests/browser/workflows.spec.ts)
