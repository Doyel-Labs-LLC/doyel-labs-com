# Optional page replays

Choose **Replays → Review replays** in private analytics after setting the date range. Changing dates, refreshing, hiding the tab, closing the library or waiting ten minutes clears the in-memory view. Close replays leaves the stored records intact.

## Reviewing a session

**Expand** gives the page more space and moves the click history alongside it on larger screens. Select a time in the history or use the previous and next click buttons to pause at an event. Gold marks below the timeline show when clicks occurred. **Skip idle time** appears for gaps longer than three seconds. It shortens quiet periods during playback and preserves the original timestamps. Escape returns to the dashboard.

**Click heatmap** combines the filtered sample for the selected page and device. When more than one recording matches, choose **This replay only** to isolate the selected recording. The list ranks up to ten clusters of nearby clicks within the same section. Choose a spot to scroll to it. Multiple spots can belong to the same product. Counts represent clicks, including repeats, and cannot establish unique visitors or conversions.

## Release and rollback

1. Apply `migrations/location/0004_replay_gate.sql` to the analytics D1 database. It starts disabled on first installation and preserves an existing switch.
2. Run the build, analytics and browser suites with Cloudflare collection enabled using a synthetic token and local interceptors. Cover consent, contact cancellation, privacy signals, time limits, identity, playback, expiry and mobile. Also verify the disabled privacy notice.
3. Check the deployed privacy and security disclosures. Signed-out report requests must stop at Access with no caching. Verify the library from an authorized owner session. Keep collection disabled if a check fails.
4. Use the analytics D1 console to set the switch. A disabled switch refuses starts and subsequent uploads. The optional invitation may remain visible. Existing records will still expire normally.

To disable collection run

```sql
UPDATE replay_gate SET enabled = 0 WHERE singleton = 1;
SELECT enabled, hour, admissions FROM replay_gate WHERE singleton = 1;
```

To enable after verification run

```sql
UPDATE replay_gate SET enabled = 1 WHERE singleton = 1;
SELECT enabled, hour, admissions FROM replay_gate WHERE singleton = 1;
```

## Data handling

- Treat replays as sensitive behavioral data. Avoid copying them into logs or support tickets. If access is in doubt, disable collection and restrict the private application in Cloudflare Access.
- Each replay covers one opt-in on Home or Work. A global limit of twelve admissions per UTC hour includes failed storage attempts. Public submissions can be artificial. Do not treat them as proof of identity or a verified conversion.
- D1 holds the switch, UTC hour and count. Data is isolated by the `replay:v1:` prefix in the existing Cloudflare KV binding. Every write expires after 1,209,600 seconds. The reader independently excludes expired hours. New replays may take time to appear. At most 40 are shown by hour, in arbitrary order within each hour.
- For authorized requests for early removal, narrow candidates by page and approximate UTC hour. Confirm the specific replay key before removing it in the provider console. Never clear the namespace. It also holds unrelated rate limits. If a replay cannot be distinguished safely, explain the 14-day expiration.
- Responsive layouts and network geography affect map accuracy. Filters apply to the opt-in sample only. There is no join with the aggregate product or location reports.

## Updating the playback artwork

Playback and heatmaps use the same public Home and Work images. Only the owner dashboard overlays replay data. Images are static site assets, contain no replay data and never execute page scripts. The player chooses the closest layout using section positions and estimates movement between samples. Hover effects, menus, changes to content and exact browser geometry cannot be recovered.

After a layout or public content change, run `npm run build`, then `node --import tsx scripts/render-replays.mjs` with Playwright Chromium installed (or set `REPLAY_BROWSER=chrome` for installed Chrome). This renders only the local public export. Review the new artwork and commit the matching `src/lib/replay-art.json` and hashed files under `public/media/replay/` together. Retire superseded files with the next update. Build again before testing. The browser tests use intercepted synthetic visits, including desktop Home and mobile Work, to compare cursor and heatmap positions.

## Optional linked visits

Apply `migrations/location/0005_journey.sql` to the same D1 as the replay gate. Its one-use rows contain the code digest, random source key, product, exchange stage and expiry. Access checks reject expired codes immediately. A successful upload consumes the row and the next registration prunes expired entries. The global switch blocks registration, redemption and uploads. The 12-per-hour limit applies to source clips including handoffs. The associated KV tail uses `linked:` plus the source key and expires no later than the source. If an authorized deletion is necessary, confirm both specific records and any associated handoff first.

The public catalog, updates and footer use normal links. Only an adult choosing **Allow linked visit** can create a handoff on a regular click to one of the three supported destinations. The destination removes the fragment and requests separate permission before any replay call. The handoff lasts 120 seconds and is exchanged once for an upload capability valid for 330 seconds. Only predefined public page IDs and action labels are accepted. No rewind, re-identification, background stitching or sharing with an application. The private owner view reads both parts without returning storage keys. Funnel figures are scoped to the displayed opt-in sample. Missing visits may reflect privacy choices, ad blockers, partial delivery or expiry.

- RouteWage and BAI Desk forward only a same-origin JSON POST from their public hosts through their own Worker. Never forward incoming cookies, credential headers or visitor network metadata. ConnectionLoop uses a credential-free CORS POST restricted to its exact origin on the upload endpoint. Do not add CORS to the dashboard or its read APIs.
- Keep `scripts/journey/visit.js` and `visit.css` synchronized with the RouteWage public directory and ConnectionLoop and BAI Desk static roots. Doxie Drop stays outside linked replay. Refresh public artwork using `node scripts/journey/render.mjs <routewage-dist> <connectionloop-root> <baidesk-root>` and rebuild. Run `node --import tsx scripts/journey/test.mjs <routewage-dist> <connectionloop-root> <baidesk-root>` against a collection-enabled local build. Every browser request in this integration test is intercepted. Set REPLAY_BROWSER to chrome for installed Chrome.
- To pause all replay collection, use the switch above. To roll back linked collection alone, revert the studio feature first, then the destination integrations. Do not drop tables or clear the shared namespace.

Run `node scripts/journey/relay.mjs <routewage-root> <baidesk-root>` after changing either proxy. It executes the Worker code with Miniflare and tests redirect refusal, status handling, credential stripping, origin and privacy controls. Browser mocks alone do not exercise Worker request handling.
