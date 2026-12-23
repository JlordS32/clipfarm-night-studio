# ClipFarm Night Studio

> [!NOTE]
> **Night Studio may be buggy, and I'm not actively working on it anymore.** I've lost interest in taking it further for now, but I may pick it up again if it gains traction. Pull requests and fixes are welcome. See [how to contribute](CONTRIBUTING.md), and star the repo if you'd like to see it continue.

Night Studio is the web app for [ClipFarm](https://github.com/JlordS32/clipfarm-backend), which turns long streams into short vertical clips. Paste a recording link, pick the moments worth keeping, then review, edit and publish the clips. It runs on your own computer.

![Reviewing a finished clip in Night Studio](docs/images/clip-review.png)

![Designing a clip layout in Night Studio](docs/images/layout-editor.png)

The screenshots use demo data.

## Set up

Night Studio needs the [ClipFarm backend](https://github.com/JlordS32/clipfarm-backend) running on the same computer, so set that up first.

Use Node.js 24 or newer. Start the ClipFarm backend at `http://127.0.0.1:8000` and check `/health/ready`. Set `CLIPFARM_API_TOKEN` in the terminal environment or this repo's ignored `.env.local`, using the owner token configured on the backend.

```powershell
npm ci
npm run build
npm start
```

Open [Night Studio](http://127.0.0.1:4173) and enter the one-time code printed in the terminal. The release server binds to loopback and keeps the backend token on the server. Keep the launch terminal open. Restart the process to end the session or get a new sign-in code.

Use `npm run dev` for Vite hot reload at [the development address](http://127.0.0.1:5173). Failed backend requests are printed in the browser console as `[Night Studio]`, and proxied failures are also printed in this terminal. The same failure is repeated at most once a minute. The development gateway uses the configured token server-side and defaults to read-only. Set `CLIPFARM_DEV_COMMANDS=1` when testing commands with an isolated backend on a trusted machine. Use the built app and its sign-in step for normal operation.

For a parallel development instance, set `CLIPFARM_API_PORT=8011` in the backend terminal and run `clipfarm start --api-only`. In the frontend terminal, set `CLIPFARM_API_UPSTREAM=http://127.0.0.1:8011` and run `npm run dev -- --port 5181`. Open [Dashboard](http://127.0.0.1:5181/dashboard). The API token must match in both terminals.

Night Studio lets you paste a recording link, pick moments, review clips, and follow clip jobs, the model account and activity history. On desktop, use keyboard shortcuts to work through **To review** on the **Clips** page.

Open **Gallery** to browse rendered clips as posters. Filter by title, streamer, review status, duration, or render dates. Use **Group by** to organize results by render month, render day, streamer, or review status, or show them as one grid. Gallery requires the backend version that provides `/v1/clips/gallery`.

In **Recordings**, search by title, source, or streamer name and filter by streamer, platform, or scan state. Each row links to its assigned streamer profile when one exists. The Recordings library uses `/v1/scans/library`.

In **Settings → General → Editorial accounts**, use **Switch account** to choose the terminal account or a separate ClipFarm login. The dialog gives you the sign-in command to run from the ClipFarm backend folder. After sign-in, select **Check status**. Open **Usage** to see the rate limits Codex or Claude Code reports for the selected subscription.

Choose a model from a signed-in account in **Default model**, **Find moments** or **Clip a time range**. The model determines which account runs the job. If a provider needs sign-in or hits its quota, resume that provider from the account banner when it is ready.

In **Settings → System → Storage**, open **Clear clips** and choose a range from **Today** to **All time**. Review the number of rendered clips before confirming. The date range follows each clip's latest render in your local time zone.

| Step | Required backend processes |
| --- | --- |
| Find moments in a recording | API (`clipfarm start`) and scanner (`clipfarm scanner`) |
| Turn picked moments into clips | Processing worker (`clipfarm worker`) with editorial enabled |
| Watch and review clips | API, PostgreSQL and accessible artifact storage |
| Clip a known time range | API and processing worker |
| Render a requested change | API and processing worker (no model call) |
| Free storage by deleting | API; files still in use are freed by `clipfarm cleanup --apply` |
| Change settings | API; the worker and scanner pick up saved settings on their next job |

Request changes records the decision and renders a new version that needs its own approval. Retrying a clip job depends on the backend's stage budget; resuming the model account requires no model call to be running.

## Verify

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

## License

[MIT](LICENSE). Fonts, components and marks from others are listed in [third-party notices](THIRD_PARTY_NOTICES.md).
