# Release verification and follow-up queue

21 November 2026

Phases 2 through 6 are implemented in the frontend. The built dashboard was checked in Edge against the running backend using read-only requests. The API reported ready and returned empty clip, job, scan, watch, and event lists. The automated browser suite uses an isolated backend fixture and the built local launcher.

| Phase | Isolated verification | Queued live acceptance |
| --- | --- | --- |
| 2. Review | Authenticated MP4 seeking with HTTP 206, stale decision rejection, pinned revision, decision persistence on reload, independent desktop queue scrolling with keyboard selection, narrow-screen clip navigation, comparison dialog selection and focus restoration, legacy Review redirect and pagination with no matches on the first page | Review a dedicated, succeeded clip in FastAPI and confirm its recorded decision and attribution. Requires a real render the owner has approved for the check. |
| 3. Runs and imports | Simulated outage, idempotency key reuse after a reload in the same tab, navigation to run and stage details | Submit a known-range recording on a test run, follow the worker into review, and exercise eligible retry and quota or sign-in recovery. Requires a test recording and the relevant worker configuration. |
| 4. Find moments | Reload a partial scan, submit multiple picks, and observe a capacity wait clear while another pick fails | Complete a real scan, verify retained candidates and gaps, and confirm concurrent/repeated picks reuse production runs. Requires a test recording and a running scanner. |
| 5. Sources | Create and edit watches, pause candidate intake with recording active, then pause capture and show draining | Verify independent switches, an asynchronous drain, stale provider data, and stalled media against a controlled live channel. Requires a watch the owner approves for the check and live services. |
| 6. Release | Local launcher sign-in, same-origin media and commands, cross-origin rejection, authenticated direct-link reload, narrow viewport | Run the documented setup in a fresh Windows environment as part of the first owner walkthrough. |

## Backend follow-ups

- **Complete history at timestamp boundaries.** Jobs use a timestamp-only cursor and can skip equal timestamps between pages. The frontend labels that limitation. Recording history currently shows the latest scan page. A composite cursor would support complete traversal where needed.
- **Account reconciliation.** The dashboard can ask the service to resume eligible work after recovery. Ambiguous invocations still require the backend CLI for reconciliation. Leave the account or run blocked until that recovery is available.
- **Media previews.** Clip lists use editorial titles and status. The API does not provide a poster for every clip, so the dashboard plays the registered render on the detail screen.
- **Owner edits, deletion and live updates.** Verified against the fixture only: edit form submission, deletion results and the change stream reconnect. Queue live checks: render a requested change on a real clip, delete a recording with shared runs, and confirm the stream refreshes views as jobs progress.
