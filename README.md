# ClipFarm Night Studio

Local owner dashboard for the ClipFarm service. The first increment opens the live clip library and plays private renders.

## Run locally

1. Start the ClipFarm API at `http://127.0.0.1:8000` and check `/health/ready`.
2. Set `CLIPFARM_API_TOKEN` in the terminal environment or in this repo's ignored `.env.local`. Use the owner token from the backend configuration. Keep its name unchanged so Vite reads it only on the server.
3. Run these commands from the frontend checkout.

```powershell
npm ci
npm run dev
```

Open [Night Studio](http://127.0.0.1:5173). An empty library means the service has no rendered clips to display. The dev server forwards clip and artifact reads, including media Range requests. The built files require an authenticated local serving setup before release.

## Verify

```powershell
npm run build
npm run lint
```

The current screen supports reading and playback. Review decisions, imports, and live controls follow in later increments.
