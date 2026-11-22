# ClipFarm Night Studio

A local owner app for finding moments in recordings and reviewing the clips made from them.

## Run on Windows

Use Node.js 24 or newer. Start the ClipFarm backend at `http://127.0.0.1:8000` and check `/health/ready`. Set `CLIPFARM_API_TOKEN` in the terminal environment or this repo's ignored `.env.local`, using the owner token configured on the backend.

```powershell
npm ci
npm run build
npm start
```

Open [Night Studio](http://127.0.0.1:4173) and enter the one-time code printed in the terminal. The release server binds to loopback and keeps the backend token on the server. Keep the launch terminal open. Restart the process to end the session or get a new sign-in code.

Use `npm run dev` for Vite hot reload at [the development address](http://127.0.0.1:5173). The development gateway uses the configured token server-side and defaults to read-only. Set `CLIPFARM_DEV_COMMANDS=1` when testing commands with an isolated backend on a trusted machine. Use the built app and its sign-in step for normal operation.

Night Studio currently focuses on the core loop: paste a recording link, pick moments, review the clips.

| Step | Required backend processes |
| --- | --- |
| Find moments in a recording | API (`clipfarm start`) and scanner (`clipfarm scanner`) |
| Turn picked moments into clips | Processing worker (`clipfarm worker`) with editorial enabled |
| Watch and review clips | API, PostgreSQL and accessible artifact storage |
| Change settings | API; the worker and scanner pick up saved settings on their next job |

The UI accepts an available model identifier supplied by the owner. A change request records a review decision. Run recovery depends on the backend's stage budget and account state.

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
