// 지급 지갑 하나를 여러 기능이 같이 쓰므로, 예약된 nonce 중 가장 큰 값을 모든 지급 테이블에서 찾는다.
// 1.0.0.28 이전 DB에도 안전하도록 첫 IEUM 지급 테이블은 있을 때만 읽는다.
export const PAYOUT_NONCE_SQL=`SELECT greatest(
  coalesce((SELECT max(payout_nonce) FROM ieum_vouchers),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_trial_claims),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_accrual_checkins),-1),
  coalesce(CASE WHEN to_regclass('public.ieum_faucet_claims') IS NOT NULL THEN (xpath('/row/n/text()',query_to_xml('SELECT max(payout_nonce) AS n FROM ieum_faucet_claims',false,true,'')))[1]::text::bigint END,-1)
)::text AS nonce`;
