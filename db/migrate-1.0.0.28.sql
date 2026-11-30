-- 1.0.0.28: 웹 지갑 첫 IEUM 지급 기록. 여러 번 실행해도 안전합니다.
-- 되돌리기: 다른 테이블이 참조하지 않으므로 DROP TABLE로 지울 수 있습니다(지급 기록과 nonce 예약도 사라지니 지급 지갑 nonce를 먼저 확인).
CREATE TABLE IF NOT EXISTS ieum_faucet_claims (
  address text PRIMARY KEY CHECK(address ~ '^0x[0-9a-f]{40}$'),
  ip text NOT NULL,
  kst_date date NOT NULL,
  amount_wei numeric(78,0) NOT NULL CHECK(amount_wei>0),
  status text NOT NULL CHECK(status IN ('paying','sent','uncertain')),
  payout_nonce bigint,
  payout_raw_tx text,
  payout_hash text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ieum_faucet_claims_nonce_idx ON ieum_faucet_claims(payout_nonce) WHERE payout_nonce IS NOT NULL;
CREATE INDEX IF NOT EXISTS ieum_faucet_claims_day_idx ON ieum_faucet_claims(kst_date);
