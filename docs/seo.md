# SEO, discovery and bilingual editing

The public site already emits the core SEO primitives. This doc is the checklist
to re-verify them once the production domain is connected. **No domain is set
yet**; leave `NEXT_PUBLIC_SERVER_URL` empty locally and in preview deployments.

## Temporary noindex (current state)

Every public response is currently hidden from search engines while articles are
being populated:

- `SEO_NOINDEX=true` is set locally and in the example env file. It adds both
  `<meta name="robots" content="noindex, nofollow">` and
  `X-Robots-Tag: noindex, nofollow` on every response.
- If the switch is unset, the site still noindexes automatically until
  `NEXT_PUBLIC_SERVER_URL` is set, so a fresh deployment cannot be indexed by
  accident.
- The shared decision lives in `src/features/seo/lib/noindex.ts`; the metadata
  uses `siteRobots()` and `next.config.ts` adds the defensive HTTP header.
- Admin, 404 and preview pages keep their existing noindex rules regardless.

**To go live:** set the real `NEXT_PUBLIC_SERVER_URL`, set `SEO_NOINDEX=false`,
redeploy, verify the tags are gone, then submit the sitemaps in Google Search
Console. Do not submit anything while the noindex header is present.

## Canonical origin

`NEXT_PUBLIC_SERVER_URL` is the single source of truth for the canonical origin.

- It drives `metadataBase`, canonical URLs, `hreflang` alternates, JSON-LD and
  absolute feed/sitemap URLs through `src/features/seo/lib/serverURL.ts`.
- It is also passed to Payload as `serverURL`, so Resend password-reset and
  verification links use the real host instead of a relative/deployment URL.
- When unset, the code falls back to Vercel's production/deployment host. That
  fallback is safe for previews but must not be the final canonical host.
- Set it in Vercel only when the domain is ready, for example
  `NEXT_PUBLIC_SERVER_URL=https://akarattv.ma` (no trailing slash). Pick one host
  (apex or `www`) and redirect the other at the Vercel/DNS level.

The admin lives at `/idara` and is marked `noindex, nofollow`. Old `/admin`
intentionally returns 404 — no redirect, because this is obscurity rather than
a security boundary. `robots.txt` disallows both paths for stale links.

## What is already implemented

- Locale-aware metadata in `src/app/(frontend)/[locale]/layout.tsx`:
  `metadataBase`, description, icons, manifest and `alternates`.
- Canonical URLs plus `hreflang` (`ar`, `fr`, `x-default`) on articles and
  category/info pages; alternates are only emitted when both locales exist.
- JSON-LD graphs: `NewsArticle`, `BreadcrumbList`, `Organization`, `WebSite`
  and info-page schemas from `src/features/seo/lib/seo.ts`.
- Open Graph images (1200×630 PNG): the website logo alone on home, category,
  region and info pages; the article hero image alone on article pages (with
  the logo as fallback when no hero loads). No generated text overlays. There
  is no separate `twitter-image` file: the `opengraph-image` output is the
  share image; add a `twitter-image.tsx` only if a distinct X card is wanted.
- `/sitemap.xml` (hourly, one URL per locale with alternates).
- `/news-sitemap.xml` (Google News, last 48 hours, both locales).
- Per-locale `/ar/rss.xml` and `/fr/rss.xml`, plus per-category RSS feeds.
- `robots.txt` advertises both sitemaps and disallows `/idara`, `/admin`,
  `/api` and `/payload-jobs`.
- `noindex` on 404/global-not-found pages and on preview articles.
  Feeds include `language`, `lastBuildDate`, `guid` and `atom:link` self URLs.

## Bilingual editing

Use Payload's built-in **Copy to locale** action (document three-dot menu):

1. Fill the Arabic version and save the draft.
2. **Copy to locale** → choose French. Payload opens the French locale with
   empty fields filled and existing translations left intact.
3. Translate in place. Tick **Overwrite existing** only when replacing French
   deliberately.

There is no custom side-by-side editor. Because localization fallback is on, an
empty French field may display Arabic in the UI; confirm the French value was
actually saved before publishing.

## Domain setup checklist (deferred)

1. Connect the domain in Vercel, set `NEXT_PUBLIC_SERVER_URL` to the chosen
   canonical origin, and flip `SEO_NOINDEX=false`.
2. Redeploy, then request `/robots.txt`, `/sitemap.xml`, `/news-sitemap.xml`,
   `/ar/rss.xml` and `/fr/rss.xml`.
3. Inspect rendered HTML and response headers of home, an article and a category:
   canonical, `hreflang` and JSON-LD must contain the real domain, and neither
   `noindex` nor `X-Robots-Tag` should remain — never `localhost` or `vercel.app`.
4. Verify `/idara/login` works and `/admin` returns 404.
5. Submit both sitemaps in Google Search Console (and Bing Webmaster Tools).
6. Run a published article through Google's Rich Results Test.
7. Confirm Google News publication eligibility once real recent content exists.

`hreflang` currently uses `ar` and `fr`. `ar-MA`/`fr-MA` is an optional
refinement, not a blocker.

## Verification

```bash
npx tsc --noEmit
npx vitest run tests/int/admin/adminRoute.int.spec.ts tests/int/seo/seoDocs.int.spec.ts tests/int/seo
npm run build
```
