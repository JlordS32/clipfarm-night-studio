# ClipFarm frontend design

Carbon is ClipFarm's dark workspace for finding moments in a recording and reviewing the resulting clips. Recording names, candidate windows, job states and revision details come from the backend. Empty collections have explicit empty states.

## Workspace

The desktop sidebar links to **Find moments**, **Recordings**, **Clips** and **Settings**. Quick access opens the two most recent recordings when available. On narrow screens the four destinations move to the top and content stacks vertically.

**Search workspace** opens with Ctrl+K or Command+K. It matches page names and loaded recording and clip titles. Load more recordings or clips inside the dialog to extend the search. Arrow keys move through results, Enter opens a match, and Escape closes the dialog. [Workspace shell](../src/features/workspace/shell.tsx)

## Surfaces and type

| Role | Value |
| --- | --- |
| Canvas | `#0D0D0F` |
| Panel | `#171719` |
| Divider | `#2B2B30` |
| Primary text | `#FAFAFA` |
| Secondary text | `#A1A1AA` |
| Live or approved | `#AFBFB5` |
| Waiting or needs review | `#B2ADCF` |
| In progress | `#A5ADC5` |

Use DM Sans for controls and body text, with system fallbacks and tabular numerals. White primary buttons mark the next action. Status markers have adjacent text labels. Keyboard focus uses a visible outline. [Shared theme](../src/index.css)

## Screens

| Screen | Primary interaction |
| --- | --- |
| Find moments | Paste a recording link, optionally name it, and choose an editorial model. The form remembers this browser's last model and falls back to the configured default. Recent recordings, clip previews and activity link back to the owner's work. |
| Recordings | Open a scan from the newest-first list. Each row shows its timestamp, state and candidate count. Load more to reach older scans. |
| Recording detail | Inspect coverage and gaps, then choose a candidate from the timeline or moments list. The player uses YouTube start and end bounds or a Twitch start offset. Check the moments to produce and follow their queue states to review or run details. |
| Clips | Filter or search loaded clips. Selecting a row updates the preview. **Review clip** opens the revision and its review history. |
| Clip review | Play the render, inspect its editorial and technical details, and approve, reject or request changes for the opened revision. If a newer render exists, open its revision before submitting another decision. |
| Processing run | Inspect the run's source range, disposition and recorded stages. Available actions depend on the run state. |
| Settings | Edit model defaults, scan limits and production concurrency. Saving sends changed fields to the backend. The environment summary is read-only. |

Clip previews load private media from the same-origin artifact endpoint as they approach the viewport. The preview preserves the full frame. Video duration comes from render metadata or the decoded file. **Still** identifies a successfully decoded image, and **Preview unavailable** identifies media the browser cannot render. Revision labels are one-based in the interface. Review commands carry the backend's exact revision ID. [Clip previews](../src/features/clips/clip-card.tsx) · [Browser workflow coverage](../tests/browser/workflows.spec.ts)
