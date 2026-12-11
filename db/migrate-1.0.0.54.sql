-- 1.0.0.54: AAH → IEUM 이관 청구(1:1, 스냅샷 기준). 여러 번 실행해도 안전합니다.
-- 지급 전에는 같은 AAH 주소가 새 서명으로 받을 주소를 바꿀 수 있고, 지급 후(paid_tx)에는 바꿀 수 없습니다.
CREATE TABLE IF NOT EXISTS aah_migration_claims (
  aah_address text PRIMARY KEY CHECK(aah_address ~ '^0x[0-9a-f]{40}$'),
  ieum_address text NOT NULL CHECK(ieum_address ~ '^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$'),
  amount_wei numeric(78,0) NOT NULL CHECK(amount_wei>0),
  snapshot_height bigint NOT NULL,
  signature text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  paid_tx text,
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS aah_migration_claims_unpaid_idx ON aah_migration_claims(created_at) WHERE paid_tx IS NULL;
