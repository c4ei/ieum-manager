-- 1.0.0.96 Threads 댓글 이벤트
CREATE TABLE IF NOT EXISTS ieum_threads_events (
  media_id text PRIMARY KEY,
  label text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  cap integer NOT NULL DEFAULT 1000,
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ieum_threads_claims (
  id bigserial PRIMARY KEY,
  media_id text NOT NULL,
  reply_id text NOT NULL UNIQUE,
  username text NOT NULL UNIQUE,
  address text NOT NULL UNIQUE,
  amount_wei numeric NOT NULL,
  status text NOT NULL DEFAULT 'paying',
  payout_nonce bigint,
  payout_raw_tx text,
  payout_hash text,
  payout_from text,
  last_error text,
  replied boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ieum_threads_claims_media_idx ON ieum_threads_claims(media_id);
CREATE TABLE IF NOT EXISTS ieum_threads_token (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id=1),
  token text NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
