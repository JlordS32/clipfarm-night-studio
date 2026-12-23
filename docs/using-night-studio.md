# Using Night Studio

What each page does and which backend parts it needs. Setting it up is in [the root README](../README.md#set-up).

Night Studio lets you paste a recording link, pick moments, review clips, and follow clip jobs, the model account and activity history. On desktop, use keyboard shortcuts to work through **To review** on the **Clips** page.

Open **Gallery** to browse rendered clips as posters. Filter by title, streamer, review status, duration, or render dates. Use **Group by** to organize results by render month, render day, streamer, or review status, or show them as one grid. Gallery requires the backend version that provides `/v1/clips/gallery`.

In **Recordings**, search by title, source, or streamer name and filter by streamer, platform, or scan state. Each row links to its assigned streamer profile when one exists. The Recordings library uses `/v1/scans/library`.

In **Settings → General → Editorial accounts**, use **Switch account** to choose the terminal account or a separate ClipFarm login. The dialog gives you the sign-in command to run from the ClipFarm backend folder. After sign-in, select **Check status**. Open **Usage** to see the rate limits Codex or Claude Code reports for the selected subscription.

Choose a model from a signed-in account in **Default model**, **Find moments** or **Clip a time range**. The model determines which account runs the job. If a provider needs sign-in or hits its quota, resume that provider from the account banner when it is ready.

In **Settings → System → Storage**, open **Clear clips** and choose a range from **Today** to **All time**. Review the number of rendered clips before confirming. The date range follows each clip's latest render in your local time zone.

## What needs to be running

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
