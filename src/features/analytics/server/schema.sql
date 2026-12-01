CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  slot text,
  page_path text NOT NULL,
  locale text NOT NULL,
  device_class text NOT NULL,
  referrer_type text NOT NULL,
  visitor_hash text NOT NULL,
  event_country text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS analytics_events_type_entity_time_idx
  ON analytics_events (event_type, entity_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS analytics_events_time_idx
  ON analytics_events (occurred_at DESC);

CREATE TABLE IF NOT EXISTS analytics_rate_limits (
  ip_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  event_count integer NOT NULL DEFAULT 0,
  blocked_until timestamptz
);

CREATE TABLE IF NOT EXISTS analytics_click_claims (
  visitor_hash text NOT NULL,
  entity_id text NOT NULL,
  slot text NOT NULL,
  claimed_at timestamptz NOT NULL,
  PRIMARY KEY (visitor_hash, entity_id, slot)
);

CREATE INDEX IF NOT EXISTS analytics_click_claims_claimed_at_idx
  ON analytics_click_claims (claimed_at);

CREATE TABLE IF NOT EXISTS analytics_daily_aggregates (
  day date NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  event_type text NOT NULL,
  locale text NOT NULL,
  slot text NOT NULL DEFAULT '',
  views integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  unique_visitors integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, entity_type, entity_id, event_type, locale, slot)
);

CREATE TABLE IF NOT EXISTS analytics_rollup_days (
  day date PRIMARY KEY,
  rolled_up_at timestamptz NOT NULL DEFAULT now()
);

-- Anonymous measurement deliberately has no identity, device or context
-- columns. event_id is a random retry key, never a visitor identifier.
CREATE TABLE IF NOT EXISTS analytics_anonymous_events (
  event_id uuid PRIMARY KEY,
  occurred_at timestamptz NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  event_type text NOT NULL,
  locale text NOT NULL,
  slot text
);

CREATE INDEX IF NOT EXISTS analytics_anonymous_events_time_idx
  ON analytics_anonymous_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS analytics_anonymous_events_type_entity_time_idx
  ON analytics_anonymous_events (event_type, entity_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS analytics_anonymous_daily (
  day date NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  event_type text NOT NULL,
  locale text NOT NULL,
  slot text NOT NULL DEFAULT '',
  views integer NOT NULL DEFAULT 0,
  clicks integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, entity_type, entity_id, event_type, locale, slot)
);
