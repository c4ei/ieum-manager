// 지급 지갑 하나를 여러 기능이 같이 쓰므로, 예약된 nonce 중 가장 큰 값을 모든 지급 테이블에서 찾는다.
// $1 = 지급 주소(payout_from). 옛 0x 지급 행은 payout_from이 NULL이라 NULL로 부르면 옛 지갑 nonce를 이어 간다.
// 1.0.0.28 이전 DB에도 안전하도록 첫 IEUM 지급 테이블은 있을 때만 읽는다.
export const PAYOUT_NONCE_SQL=`SELECT greatest(
  coalesce((SELECT max(payout_nonce) FROM ieum_vouchers WHERE payout_from IS NOT DISTINCT FROM $1::text),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_trial_claims WHERE payout_from IS NOT DISTINCT FROM $1::text),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_accrual_checkins WHERE payout_from IS NOT DISTINCT FROM $1::text),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_faucet_claims WHERE payout_from IS NOT DISTINCT FROM $1::text),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_threads_claims WHERE payout_from IS NOT DISTINCT FROM $1::text),-1),
  coalesce((SELECT max(payout_nonce) FROM ieum_node_event_claims WHERE payout_from IS NOT DISTINCT FROM $1::text),-1)
)::text AS nonce`;
// 체인 pending nonce와 DB 예약 nonce 중 큰 값을 다음 nonce로 쓴다.
export async function nextPayoutNonce(client,rpcCall,wallet){
  const chain=Number(BigInt(await rpcCall('eth_getTransactionCount',[wallet.address,'pending'])));
  const reserved=Number((await client.query(PAYOUT_NONCE_SQL,[wallet.nonceScope])).rows[0].nonce)+1;
  return Math.max(chain,reserved);
}
