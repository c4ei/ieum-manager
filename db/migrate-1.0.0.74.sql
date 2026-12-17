-- 1.0.0.74 계약 배포 검토: 자동 판정에 걸린 계약의 유료 검토(19 USDT)·승인, 반려 사유·해결안(200 USDT).
-- 승인은 생성 코드(생성자 값 제외) keccak 해시에 묶임. 소스는 검토용으로만 보관.
CREATE TABLE IF NOT EXISTS ieum_contract_reviews(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  code_len integer NOT NULL,
  bytecode text NOT NULL,
  source text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'solidity',
  name text NOT NULL DEFAULT '',
  deployer text NOT NULL DEFAULT '',
  reasons jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'unpaid',
  reject_reason text,
  advice_status text,
  advice_text text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  decided_at timestamptz,
  advice_paid_at timestamptz,
  advice_done_at timestamptz);
CREATE INDEX IF NOT EXISTS ieum_contract_reviews_account ON ieum_contract_reviews(account_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ieum_contract_reviews_approved ON ieum_contract_reviews(code_hash) WHERE status='approved';
ALTER TABLE ieum_proof_orders ADD COLUMN IF NOT EXISTS review_id uuid;
-- 장부 사유에 검토·해결안 결제를 더한다(1.0.0.67 제약을 넓힘. 시작할 때 67 다음에 적용되므로 순서 유지).
ALTER TABLE ieum_proof_ledger DROP CONSTRAINT IF EXISTS ieum_proof_ledger_reason_check;
ALTER TABLE ieum_proof_ledger ADD CONSTRAINT ieum_proof_ledger_reason_check CHECK(reason IN ('deposit','plan','admin','report','creview','cadvice'));
