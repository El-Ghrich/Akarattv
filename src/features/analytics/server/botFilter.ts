const BOT_UA =
  /(?:bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|playwright|puppeteer|curl|wget|python-requests|postman)/i

/**
 * Beacons always come from a real browser. Empty or automation-like user
 * agents are dropped before any database work so crawlers cannot pollute the
 * event stream.
 */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true

  return BOT_UA.test(userAgent)
}
