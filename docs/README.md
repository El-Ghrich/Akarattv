# Akarat TV — project brief

The root ` README.md ` is still Payload starter boilerplate. This file is the short
source of truth. Details: [analytics](./analytics.md) · [ad creatives](./ads-spec.md) ·
[SEO](./seo.md).

## Stack

- Next.js 16 App Router + React 19 + Payload 3.93; Node 22+, pnpm.
- Bilingual: `ar` (RTL, default) and `fr`; every report day uses
  `Africa/Casablanca` (UTC+0 since 2026-09-20).
- Collections: Users, Media, Authors, Categories, Regions, Articles, Videos,
  Advertisers, Ads.
- Public routes: `src/app/[locale]`; admin: `/idara`; custom report:
  `/idara/ads-report`. Old `/admin` intentionally 404s (no redirect).
- Bilingual editing: use Payload's built-in **Copy to locale** action; there is
  no custom side-by-side editor. See [SEO](./seo.md#bilingual-editing).

## Services

| Service | Use |
| --- | --- |
| Payload DB (`DATABASE_URL`) | Content, users, admin, jobs |
| Analytics DB (`ANALYTICS_DATABASE_URL`) | Separate Postgres (provider-agnostic; e.g. Supabase/Neon); own schema and migrations |
| Resend | Payload auth emails; shared config for future newsletter sends |
| Cloudflare R2 | Media; local storage fallback when unset |
| Vercel | Hosting + schedules |
| Sentry | Errors and performance |
| GTM/GA4 | Consent-gated audience measurement |

## Analytics essentials

- Two exclusive streams: consent wins; otherwise anonymous only when
  `NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED=true` is set in production.
  `Sec-GPC: 1` opts out of anonymous only.
- Anonymous events carry no IP, UA, visitor hash, page path, referrer, device,
  country, cookie or persistent id. The random UUID is a retry key only.
- Reports read rolled-up aggregates only: never raw events, never Article/Ad
  document writes.
- Views, clicks and CTR are combined with explicit consented/anonymous splits.
  Unique visitors stay consented-only, per day, never additive.
- Beacons return empty `204` + `no-store`; failures degrade without breaking
  pages, admin or redirects.
- Full rules: [analytics.md](./analytics.md).

## Ads essentials

- Sizes, ratios, weights and safe margins: [ads-spec.md](./ads-spec.md).
- Clicks go through `/api/ads/[id]/click`; only one stream records the click,
  and the redirect works even if analytics fails.

## Operations

- On a fresh Payload database run `npm run payload -- migrate`; `next build`
  does not migrate. Generated migrations live in `src/migrations`.
- Apply analytics schema with `npm run analytics:migrate`; `next build` does not
  migrate.
- Analytics rollup runs hourly (`0 * * * *`) in `Africa/Casablanca` through the
  private function `api/analytics/maintenance` (reduced to limit free-tier DB load).
  Payload publishing still runs daily at `/api/payload-jobs/run`.
- Brand assets: `public/logo-green.svg` and `public/logo-white.svg` are the
  canonical logos. After replacing them, run
  `node scripts/generate-brand-assets.mjs` to regenerate the PNG rasters,
  favicons and PWA icons. Favicons/PWA icons use `logo-green.svg` on a
  transparent background (no solid green square). Share images use the logo
  alone (or the article hero on article pages); see [SEO](./seo.md).
- Verify: `npx tsc --noEmit`, `npx vitest run`, `npm run build`; E2E is separate:
  `npm run test:e2e`.
- Vitest clears the `R2_*` variables in `vitest.setup.ts`, so all test uploads
  go to local disk (`/media`, gitignored) and never touch the production R2
  bucket. Dev and production still use R2. `payload.config.ts` also skips the
  dev schema push under `VITEST` so the missing S3 columns never trigger an
  interactive data-loss prompt; run `npm run payload -- migrate` after schema
  changes.
- Image optimization: Vercel's `/_next/image` rejects extensionless remote URLs
  with `OPTIMIZED_EXTERNAL_IMAGE_REQUEST_UNAUTHORIZED`. `imageOptimizationSrc()`
  in `src/shared/lib/media.ts` prefers the largest generated `.webp` derivative
  for every `<Image src>`, and `withFilenameExtensionOnSignedURL()` plus
  `Media.beforeOperation` append a MIME-derived extension to extensionless
  uploads before the R2 key/receipt are created. Legacy extensionless R2 objects
  still need a one-time rename (append `.jpg`) and a Vercel cache purge.
- Known blocker: `npm run lint` fails on a pre-existing
  `@typescript-eslint/no-empty-object-type` config mismatch.

## Configuration

- Payload: `DATABASE_URL`, `PAYLOAD_SECRET`, `CRON_SECRET`, optional
  `PAYLOAD_JOBS_AUTORUN` and `NEXT_PUBLIC_SERVER_URL` (canonical origin; also
  used for Payload auth links). Admin tokens expire after 4 hours
  (`auth.tokenExpiration` in `src/collections/Users.ts`). See [SEO](./seo.md).
- Email: `RESEND_API_KEY`, `RESEND_FROM_ADDRESS`, optional `RESEND_FROM_NAME`
  (default `Akarat TV`) and staging-only `RESEND_OVERRIDE_RECIPIENT_ADDRESS`.
  Unset means Payload's no-email fallback.
- Media: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL`.
- Videos: `YOUTUBE_API_KEY`.
- Analytics: `ANALYTICS_DATABASE_URL`, `ANALYTICS_SCHEMA`,
  `ANALYTICS_EVENT_SECRET`.
- SEO: `SEO_NOINDEX=true` keeps every page out of search results while content
  is added; set `SEO_NOINDEX=false` and `NEXT_PUBLIC_SERVER_URL` together at
  launch, then redeploy. See [SEO](./seo.md).
- Sentry: `SENTRY_ENABLED` (server/edge) and `NEXT_PUBLIC_SENTRY_ENABLED`
  (client). Unset disables Sentry entirely — no init, no error capture, no
  source-map upload. Set both to `true` to enable.
- Public toggles: `NEXT_PUBLIC_GTM_ID` (empty disables GTM and the consent
  banner), `NEXT_PUBLIC_ADS_DEBUG` (local only),
  `NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED` (production only; legal sign-off
  first).

## Change rule

When a change alters data flow, environment variables, schedules, privacy
behaviour or verification commands, update this file and the relevant linked doc
in the same change. Prefer short bullets over prose.
