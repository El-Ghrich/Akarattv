# Analytics

First-party analytics are stored in a separate Neon Postgres database. Payload
continues to use its own database, and the analytics tables are managed by
`ANALYTICS_DATABASE_URL` and `ANALYTICS_SCHEMA`, never by Payload migrations.

## Data flow

1. Consent-gated browser beacons send article views and ad views to
   `/api/events`.
2. Ad clicks go through `/api/ads/[id]/click`, which records the click and then
   redirects to the destination stored on the eligible ad record.
3. Raw events are written to `analytics_events`.
4. The scheduled maintenance function rebuilds daily aggregates and prunes raw
   events that are past the retention window.

The `/api/events` route always responds with an empty `204` and
`Cache-Control: no-store`. Ingestion failures are logged server-side and never
surface to the beacon.

## Daily aggregates

`analytics_daily_aggregates` is keyed by the full reporting dimension:

- `day` — the local calendar day in `Africa/Casablanca`
- `entity_type` — `ad` or `article`
- `entity_id`
- `event_type` — `ad_view`, `ad_click`, or `article_view`
- `locale` — `ar` or `fr`
- `slot` — the ad placement; an empty string for events without a slot

Each row stores:

- `views` — view events in that group
- `clicks` — click events in that group
- `unique_visitors` — distinct `visitor_hash` values in that group for that day

**Unique visitors are per day and per dimension row.** They are not additive
across days. A report that spans multiple days must label the metric as
“unique visitors per day” and must not sum the daily values into a period
unique count.

The primary key covers every dimension. The rollup writes with
`ON CONFLICT ... DO UPDATE`, so re-running a day replaces the values instead of
adding to them.

## Rollup

`runAnalyticsRollup({ store, now })` runs on every scheduled invocation:

1. Compute today and yesterday in `Africa/Casablanca`.
2. Recompute both local days from their raw events.
3. Mark each day in `analytics_rollup_days` only after its aggregates are
   written.
4. Delete raw events older than the retention window, but only for local days
   that already have a rollup marker.

`rollupDay` reads a half-open UTC window for one local day, groups events by the
six dimensions, and writes the complete day again. This makes overlapping,
duplicated, or late scheduled runs safe: the same raw events produce the same
rows, and the same rows replace themselves.

Day boundaries come from the IANA `Africa/Casablanca` timezone rules, not a
hardcoded offset. Morocco changes offset during Ramadan, so the helper also
handles 23-hour and 25-hour local days.

## Retention

`ANALYTICS_RETENTION_DAYS` is currently `90`.

For a run on local day `D`, the cutoff is `D - 90`. Raw events on local days
strictly before the cutoff are eligible for deletion. Aggregated rows are kept.
The marker table prevents pruning a day that was never rolled up.

## Scheduling

The maintenance job is a private Vercel Function target using Vercel Schedules
Beta, configured in `vercel.json`:

- schedule: `*/15 * * * *`
- timezone: `Africa/Casablanca`
- jitter: omitted, so Hobby uses its 15-minute jitter
- target: the private function `api/analytics/maintenance`

At four runs per hour this is about 2,880 runs per month, below the Hobby limit
of 5,000 runs. There is one static schedule, well below the limit of 100.

The private function target is important: Vercel does not send an
`Authorization` or Cron header to function targets, so the route must not
require `CRON_SECRET`. `handleSchedule` returns `400` for anything that is not a
valid schedule dispatch.

The `function` value is the path in the build output, relative to
`.vercel/output/functions`, without the `.func` suffix. It is not the source
filename. To verify it after changing routes or build settings:

```bash
vercel build
find .vercel/output/functions -maxdepth 4 -name '*.func'
```

The existing legacy `crons` entry in `vercel.json` runs Payload's scheduled
publishing queue. It is unrelated to analytics and is intentionally left in
place.

## Configuration

Server-only environment variables:

- `ANALYTICS_DATABASE_URL` — pooled Neon connection string
- `ANALYTICS_SCHEMA` — schema name, default `public`
- `ANALYTICS_EVENT_SECRET` — secret used to hash visitor identity

Apply schema changes separately from the application build:

```bash
npm run analytics:migrate
```

The build does not run migrations.

## Reporting

All reports read `analytics_daily_aggregates`. No report queries
`analytics_events`, so numbers stay stable after raw events are pruned and the
raw table never becomes a reporting dependency.

Reports use inclusive `Africa/Casablanca` calendar days. `resolveReportRange`
accepts `from`/`to` as `YYYY-MM-DD`:

- the end defaults to today and a future end is clamped to today
- the start defaults to the seven days ending at the end date
- the start must be on or before the end
- a range may cover at most 90 days

Unique visitors are never summed across days in any report; the reporting
layer does not expose a period-unique number.

### Advertising report

`/admin/ads-report` is a custom admin view, linked from the admin navigation
and visible only to admins. It shows, for the selected range:

- totals for views, clicks and CTR
- a per-day views/clicks chart drawn with plain CSS bars
- one row per advertiser with its ads, and one row per ad
- a per-slot breakdown for each advertiser and each ad

Slot data comes from the aggregate rows themselves. Ads that were deleted after
they delivered stay in the report as `Ad #<id> (deleted)` with the
`Unknown advertiser` bucket, so historical numbers never silently disappear.
Document fields (name, advertiser, status, dates) are joined from Payload; the
analytics database remains read-only and an Article or Ad document is never
updated for analytics.

`loadAdsReportData` scopes an advertiser export to that advertiser's ads.
Deleted ads that can no longer be attributed to an advertiser are dropped from
a scoped export, because there is no reliable way to prove they belong to the
client.

### CSV export

`GET /api/analytics/ads-report?advertiser=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD`
returns the client-facing CSV for one advertiser and the same range shown in
the report.

- admin-only; other roles receive `403`
- missing advertiser or invalid range returns `400`
- an analytics failure returns `503` instead of a partial file
- the response is `no-store`, `text/csv; charset=utf-8`, with a download
  filename

The file contains one row per ad and slot, followed by an advertiser total row.
It is UTF-8 with a BOM and CRLF line endings, so Arabic and French names open
correctly in spreadsheet apps. Fields are quoted with RFC 4180 rules, and a
leading `=`, `+`, `-`, `@`, tab or carriage return is prefixed with `'` to stop
spreadsheet formula injection.

### Ad list indicators

The Ads list has a views-and-clicks column plus two warnings, shown to admins
and editors:

- **Ending soon** — the ad is active and `now <= endDate <= now + 3 days`
- **No views** — the ad is active, started on an earlier Casablanca day, and
  has zero lifetime views

Totals come from `GET /api/analytics/entity-totals`, which accepts 1–100 ids of
one entity type and returns lifetime views and clicks for admins and editors.
Counts are batched per entity type in the browser and cached for five minutes.
When analytics is unavailable the cells show a dash and the warnings stay
hidden, so a failed request is never reported as an active campaign with zero
views.

### Article views column

The Articles list shows lifetime views for each article, read from the same
aggregate endpoint with the window starting at `2000-01-01`. Drafts are never
tracked, so the lifetime total equals the views recorded since publication.

### Weekly top articles

The admin dashboard opens with a “Top articles this week” panel for admins and
editors. It ranks article views over the last seven Casablanca days across
both editions, has no public display threshold, and degrades to an empty panel
when analytics is unavailable.

### Public “Most read”

The homepage and the article sidebar show a “Most read” widget for the current
locale. It ranks views over the last seven Casablanca days, keeps published
articles with at least 25 views, and shows the top five. The widget stays
hidden until at least five articles qualify, so a new site never renders a
nearly empty popularity block.

The data is cached for five minutes and tagged with the `articles` cache tag, so
publishing or editing an article refreshes it immediately while view counts
catch up on the next revalidation. Any analytics failure hides the widget; the
public page keeps rendering.

