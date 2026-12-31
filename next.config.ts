import { withPayload } from '@payloadcms/next/withPayload'
import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import path from 'path'
import { fileURLToPath } from 'url'

import { shouldNoindex } from './src/features/seo/lib/noindex'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/**
 * Host of the public R2 origin. `r2.dev` hostnames are per bucket and cannot be
 * wildcarded, so it has to be read from the environment rather than hard-coded.
 * When the custom domain is connected later, only R2_PUBLIC_URL changes here.
 */
let mediaHost: string | undefined

try {
  mediaHost = process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).hostname : undefined
} catch {
  mediaHost = undefined
}

const nextConfig: NextConfig = {
  // Do not advertise the framework in a response header.
  poweredByHeader: false,
  experimental: {
    // The public site and Payload admin use separate root layouts, so unmatched
    // URLs need a standalone 404 document instead of a layout-based boundary.
    globalNotFound: true,
  },
  /**
   * The logo-only `opengraph-image` routes rasterise `logo-green.svg` at
   * runtime, so include it explicitly for serverless tracing.
   */
  outputFileTracingIncludes: {
    '/**/opengraph-image': ['./public/logo-green.svg'],
  },
  images: {
    /**
     * Keep the ladder short, but include 640 so small phones at 2x DPR don't
     * have to download an 800px or 1200px variant. The optimizer generates
     * these widths on demand; no source object has to match them exactly.
     */
    deviceSizes: [400, 640, 800, 1200, 1600],
    // Fixed-size images (the 48px author avatar) pick from here.
    imageSizes: [48, 96, 128, 256, 384],
    // The optimizer prefers AVIF, then WebP, before falling back to the source.
    formats: ['image/avif', 'image/webp'],
    /**
     * R2 objects are immutable: a new upload is a new key, so a cached byte
     * range never goes stale. Next caps the browser cache at this value, which
     * is what buys us year-long caching while the media lives on `r2.dev`
     * (that origin accepts no Cache-Control of its own yet).
     */
    minimumCacheTTL: 31536000,
    remotePatterns: [
      ...(mediaHost
        ? [
            {
              protocol: 'https' as const,
              hostname: mediaHost,
              pathname: '/**',
            },
          ]
        : []),
      {
        protocol: 'https' as const,
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      // YouTube thumbnails for the homepage video section.
      {
        protocol: 'https' as const,
        hostname: 'i.ytimg.com',
        pathname: '/**',
      },
      {
        protocol: 'https' as const,
        hostname: 'img.youtube.com',
        pathname: '/**',
      },
    ],
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
      {
        pathname: '/logo-white.svg',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
  /**
   * The decorative backdrops in `public` are stable assets, so a CDN can keep
   * them for weeks instead of revalidating them on every visit.
   */
  async headers() {
    const cacheControl = {
      key: 'Cache-Control',
      value: 'public, max-age=2592000, stale-while-revalidate=86400',
    }

    const rules = [
      '/bg-960.webp',
      '/bg-1920.webp',
      '/bg-youtube-960.webp',
      '/bg-youtube-1920.webp',
    ].map((source) => ({ headers: [cacheControl], source }))

    if (shouldNoindex()) {
      // Defence in depth: even a page that sets its own robots metadata still
      // gets the staging header. Remove by setting SEO_NOINDEX=false and
      // redeploying once the real domain is live.
      rules.unshift({
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
        source: '/:path*',
      })
    }

    return rules
  },
}

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const sentryEnabled =
  typeof process.env.SENTRY_ENABLED === 'string' && process.env.SENTRY_ENABLED === 'true'

const baseConfig = withPayload(withNextIntl(nextConfig), { devBundleServerPackages: false })

export default sentryEnabled
  ? withSentryConfig(baseConfig, {
      org: 'akarat-tv',
      project: 'javascript-nextjs',
      // Source map upload only runs where SENTRY_AUTH_TOKEN is set (Vercel).
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,
      widenClientFileUpload: true,
    })
  : baseConfig
