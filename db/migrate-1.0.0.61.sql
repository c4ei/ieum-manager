-- 1.0.0.61 공증 API 충전식 잔액: 들어온 USDT는 계정 잔액에 쌓고 요금제 가격만큼 뺍니다. 모든 증감은 장부에 남깁니다.
ALTER TABLE ieum_proof_accounts ADD COLUMN IF NOT EXISTS balance_units bigint NOT NULL DEFAULT 0;
DO $$BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='ieum_proof_accounts_balance_check')
  THEN ALTER TABLE ieum_proof_accounts ADD CONSTRAINT ieum_proof_accounts_balance_check CHECK(balance_units>=0); END IF;
END$$;
-- 주문: price_units=요금제 가격(빼는 금액), amount_units=이번에 보낼 금액(부족분+끝자리로 바뀔 수 있음). 잔액 결제는 network='balance'.
ALTER TABLE ieum_proof_orders ADD COLUMN IF NOT EXISTS price_units bigint;
UPDATE ieum_proof_orders SET price_units=amount_units WHERE price_units IS NULL;
ALTER TABLE ieum_proof_orders DROP CONSTRAINT IF EXISTS ieum_proof_orders_network_check;
ALTER TABLE ieum_proof_orders ADD CONSTRAINT ieum_proof_orders_network_check CHECK(network IN ('polygon','tron','balance'));
ALTER TABLE ieum_proof_payments ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES ieum_proof_accounts(id);
CREATE TABLE IF NOT EXISTS ieum_proof_ledger(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  delta_units bigint NOT NULL,
  balance_after bigint NOT NULL,
  reason text NOT NULL CHECK(reason IN ('deposit','plan','admin')),
  ref text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ieum_proof_ledger_account ON ieum_proof_ledger(account_id,created_at DESC);
