# ClipFarm Night Studio

A local owner dashboard for clip review, recording imports and scans, and live capture controls.

## Run on Windows

Use Node.js 24 or newer. Start the ClipFarm backend at `http://127.0.0.1:8000` and check `/health/ready`. Set `CLIPFARM_API_TOKEN` in the terminal environment or this repo's ignored `.env.local`, using the owner token configured on the backend.

```powershell
npm ci
npm run build
npm start
```

Open [Night Studio](http://127.0.0.1:4173) and enter the one-time code printed in the terminal. The release server binds to loopback and keeps the backend token on the server. Keep the launch terminal open. Restart the process to end the session or get a new sign-in code.

Use `npm run dev` for Vite hot reload at [the development address](http://127.0.0.1:5173). The development gateway uses the configured token server-side and defaults to read-only. Set `CLIPFARM_DEV_COMMANDS=1` when testing commands with an isolated backend on a trusted machine. Use the built app and its sign-in step for normal operation.

| Workflow | Required backend processes |
| --- | --- |
| Browse and review existing renders | API, PostgreSQL, and accessible artifact storage |
| Clip a known time range | API and processing worker. Editorial must be enabled for model-assisted render stages. |
| Find moments and create clips | API and scanner. Selected moments need the processing worker to produce renders. |
| Monitor watches and control capture | API and enabled live services. The observer and recorder report progress independently. |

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
See [the frontend design](docs/DESIGN.md) for the Overview layout, palette, and media rules.
