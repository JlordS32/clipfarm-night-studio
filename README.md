<p align="center">
  <img src="docs/images/banner.webp" width="860" alt="Night Studio">
</p>

<h3 align="center">Where you say yes to a clip.</h3>

<p align="center">The web app for <a href="https://github.com/JlordS32/clipfarm-backend">ClipFarm</a>, which turns long streams into short vertical clips.</p>

<p align="center">
  <img src="https://img.shields.io/badge/runs%20on-your%20own%20computer-c6f135?style=flat-square" alt="Runs on your own computer">
  <img src="https://img.shields.io/badge/made%20with-React%20and%20TypeScript-3f8ef0?style=flat-square" alt="Made with React and TypeScript">
  <img src="https://img.shields.io/badge/Node-24%2B-8a8a94?style=flat-square" alt="Node 24 or newer">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-2a8f4f?style=flat-square" alt="MIT licence"></a>
</p>

<p align="center">
  <a href="#what-you-can-do">What you can do</a> &nbsp;&bull;&nbsp;
  <a href="#set-up">Set up</a> &nbsp;&bull;&nbsp;
  <a href="docs/using-night-studio.md">Guide</a> &nbsp;&bull;&nbsp;
  <a href="#work-on-the-code">Work on the code</a> &nbsp;&bull;&nbsp;
  <a href="https://github.com/JlordS32/clipfarm-backend">Backend</a>
</p>

<p align="center">
  <img src="docs/images/tour.webp" alt="A tour through the pages of Night Studio">
</p>

<p align="center"><sub>The real app with demo data. So are the pictures below.</sub></p>

> [!NOTE]
> **Night Studio is finished for now and may have bugs.** I'm not actively developing it, but I may pick it up again if it gains traction. Pull requests and fixes are welcome. See [how to contribute](CONTRIBUTING.md), and star the repo if you'd like to see it continue.

Paste a recording link, pick the moments worth keeping, then review, edit and publish the clips. It runs on your own computer.

<table>
  <tr>
    <td width="50%"><img src="docs/images/find.webp" alt="Moments found in a recording"><br><p align="center">Pick the moments</p></td>
    <td width="50%"><img src="docs/images/review.webp" alt="Reviewing a finished clip"><br><p align="center">Watch it, then decide</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/layout-editor.png" alt="Designing a clip layout"><br><p align="center">Design your own layout</p></td>
    <td><img src="docs/images/gallery.webp" alt="The gallery of clips"><br><p align="center">Every clip as a poster</p></td>
  </tr>
  <tr>
    <td><img src="docs/images/automations.webp" alt="Rules for live channels"><br><p align="center">Rules for live channels</p></td>
    <td><img src="docs/images/publishing.webp" alt="The publishing queue"><br><p align="center">The upload queue</p></td>
  </tr>
</table>

## What you can do

| Page | What it is for |
| --- | --- |
| **Recordings** | Paste a link, scan it and search what you have by title, streamer or platform |
| **Clips** | Work through **To review** with keyboard shortcuts: approve, reject or ask for a change |
| **Gallery** | Browse rendered clips as posters, filtered and grouped the way you like |
| **Settings** | Switch the model account, see its limits and clear old clips |

A change makes a new version, and that version needs its own approval. The [guide](docs/using-night-studio.md) covers each page and which backend parts it needs.

## Set up

Night Studio needs the [ClipFarm backend](https://github.com/JlordS32/clipfarm-backend) running on the same computer, so set that up first.

Use Node.js 24 or newer. Start the ClipFarm backend at `http://127.0.0.1:8000` and check `/health/ready`. Set `CLIPFARM_API_TOKEN` in the terminal environment or this repo's ignored `.env.local`, using the owner token configured on the backend.

```powershell
npm ci
npm run build
npm start
```

Open [Night Studio](http://127.0.0.1:4173) and enter the one-time code printed in the terminal. The release server binds to loopback and keeps the backend token on the server. Keep the launch terminal open. Restart the process to end the session or get a new sign-in code.

## Work on the code

Use `npm run dev` for Vite hot reload at [the development address](http://127.0.0.1:5173). Failed backend requests are printed in the browser console as `[Night Studio]`, and proxied failures are also printed in this terminal. The same failure is repeated at most once a minute. The development gateway uses the configured token server-side and defaults to read-only. Set `CLIPFARM_DEV_COMMANDS=1` when testing commands with an isolated backend on a trusted machine. Use the built app and its sign-in step for normal operation.

For a parallel development instance, set `CLIPFARM_API_PORT=8011` in the backend terminal and run `clipfarm start --api-only`. In the frontend terminal, set `CLIPFARM_API_UPSTREAM=http://127.0.0.1:8011` and run `npm run dev -- --port 5181`. Open [Dashboard](http://127.0.0.1:5181/dashboard). The API token must match in both terminals.

### Checks

```powershell
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

If Edge is already installed, set `$env:CLIPFARM_TEST_BROWSER = 'msedge'` and run the last command. Browser tests build the app and launch isolated fixture services on loopback. They use synthetic clip state and media.

See the [verification and follow-up queue](docs/release-queue.md) for live acceptance checks and backend gaps.
See [the frontend design](docs/DESIGN.md) for the design direction, palette, shadcn/ui components, notifications and screen rules.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). Fonts, components and marks from others are listed in [third-party notices](THIRD_PARTY_NOTICES.md).
