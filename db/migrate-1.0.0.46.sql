-- 1.0.0.46: 지급 지갑을 ieum1(ML-DSA)로 옮김. 여러 번 실행해도 안전합니다.
-- payout_from: 서명한 지급 주소(ieum1…). 옛 0x 지급 행은 NULL로 둡니다.
-- 새 지갑의 nonce는 0부터 다시 시작하므로 nonce 유일 조건을 (지급 주소, nonce)로 바꿉니다.
-- 되돌리기: 새 지갑 행을 지운 뒤가 아니면 옛 인덱스를 다시 만들 수 없습니다(nonce 겹침). payout_from 열은 남겨도 1.0.0.45가 무시합니다.
ALTER TABLE ieum_vouchers ADD COLUMN IF NOT EXISTS payout_from text;
ALTER TABLE ieum_trial_claims ADD COLUMN IF NOT EXISTS payout_from text;
ALTER TABLE ieum_accrual_checkins ADD COLUMN IF NOT EXISTS payout_from text;
ALTER TABLE ieum_faucet_claims ADD COLUMN IF NOT EXISTS payout_from text;
DROP INDEX IF EXISTS ieum_accrual_checkins_nonce_idx;
DROP INDEX IF EXISTS ieum_faucet_claims_nonce_idx;
CREATE UNIQUE INDEX IF NOT EXISTS ieum_accrual_checkins_from_nonce_idx ON ieum_accrual_checkins(coalesce(payout_from,''),payout_nonce) WHERE payout_nonce IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ieum_faucet_claims_from_nonce_idx ON ieum_faucet_claims(coalesce(payout_from,''),payout_nonce) WHERE payout_nonce IS NOT NULL;
-- 출석 적립은 ieum1 주소(노드 보상 연결 주소)도 받습니다.
ALTER TABLE ieum_accrual_checkins DROP CONSTRAINT IF EXISTS ieum_accrual_checkins_address_check;
ALTER TABLE ieum_accrual_checkins ADD CONSTRAINT ieum_accrual_checkins_address_check CHECK(address ~ '^(0x[0-9a-f]{40}|ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59})$') NOT VALID;
