# ClipFarm frontend design

Night Studio is a local media workspace for deciding what to review and seeing what is recording or processing. The Overview puts the next action and the clip library first. Its styling uses the restrained surfaces and dense, legible controls of a desktop media tool.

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

## Overview layout

- **Review strip.** The count and next clip title sit on the left. The white **Review next clip →** action sits on the right and wraps below the text when space is tight. Show a loading, unavailable, or empty message when there is no actionable clip. Counts reflect clips loaded in the current queue.
- **Telemetry.** Capture session, AI Editor, and Active runs use a borderless strip separated by dividers. On narrow screens, stack the metrics with horizontal dividers. Active job counts reflect the loaded recent runs.
- **Clip library.** The media frame dominates each card. Overlay the review state at the top left and the play duration or still badge at the bottom right. Place the title and variant metadata below the frame. Make the entire card a link and brighten its border on hover. Keep filters and search scoped to loaded clips, with their values in the URL.
- **Activity and source monitor.** Use muted timestamps on a continuous timeline. The source monitor uses terms such as **Feed status** and **Auto-clipping**, and distinguishes a live feed from an outdated observation. Compact drill-downs use a right chevron. At narrow widths, the side panels follow the library.

## Media and interaction

The renderer exposes private MP4 artifacts. Load thumbnails from the existing same-origin media route as cards approach the viewport. Keep video paused and muted. Use render metadata or decoded video duration for the play badge. Use **Still** only when an actual image decodes, and show **Preview unavailable** when neither format succeeds. The current backend supplies MP4s. A still fixture exercises the image path.

Show one-based revision labels to the owner and keep the database revision ID for exact-revision review commands. Card revision metadata comes from clip detail and is cached by revision. Preserve the full frame in the card preview so vertical exports keep their framing.

Keep controls keyboard-accessible with a visible neutral focus outline. Use native links for navigation and native media controls on the clip inspector. Keep status and error copy available as text.

Shared Tailwind tokens and focus styles live in [src/index.css](../src/index.css). Browser coverage includes the action strip, video and still badges, source labels, and responsive navigation. [Overview workflow test](../tests/browser/workflows.spec.ts)
