// 지급 지갑 ieum1 전환 도구(1.0.0.46). 매니저 컨테이너 안에서 실행합니다. 비밀값은 출력하지 않습니다.
//   node scripts/payout-pq.mjs status            두 지갑 주소·잔액·nonce
//   node scripts/payout-pq.mjs migrate           옛 0x 지갑 잔액을 ieum1으로 옮기는 계획만 보여 줌
//   node scripts/payout-pq.mjs migrate --send    실제로 보냄(수수료를 뺀 전액)
//   node scripts/payout-pq.mjs sweep [--send]    계약용 0x 주소(별칭)에 쌓인 이름 사용료 등을 ieum1 잔액으로 합침
import {Wallet} from 'ethers';
import {rpc} from '../lib/rpc.js';
import {LEGACY_SIGNATURE_HEX,fetchFeeQuote,pqAccountFromSeed,pqEvmAlias,quoteFee,signLegacyToPq} from '../lib/pq-payout.js';
import {formatVoucherAmount} from '../lib/vouchers.js';

// 오류 메시지에 키·시드 같은 64자리 hex가 섞여도 화면·로그에 남지 않게 가립니다.
const hide=text=>String(text||'').replace(/[0-9a-f]{64,}/gi,'[숨김]');
for(const event of ['uncaughtException','unhandledRejection'])process.on(event,error=>{console.error(`오류: ${hide(error?.shortMessage||error?.message||error)}`);process.exit(1);});
const url=process.env.IEUM_VOUCHER_RPC_URL||'',legacyKey=process.env.IEUM_VOUCHER_PRIVATE_KEY||'',seed=process.env.IEUM_PAYOUT_PQ_SEED||'';
const call=(method,params)=>rpc(url,method,params,10000).then(r=>r.result);
const [command='status',flag]=process.argv.slice(2);
if(!url)throw new Error('IEUM_VOUCHER_RPC_URL이 없습니다.');
if(!seed)throw new Error('IEUM_PAYOUT_PQ_SEED가 없습니다. .env에 넣고 컨테이너를 다시 만드세요.');
const pq=pqAccountFromSeed(seed),legacy=legacyKey?new Wallet(legacyKey).address.toLowerCase():'';
const info=async address=>{const [balance,latest,pending]=await Promise.all([call('eth_getBalance',[address,'latest']),call('eth_getTransactionCount',[address,'latest']),call('eth_getTransactionCount',[address,'pending'])]);return {address,balance:BigInt(balance),latest:Number(BigInt(latest)),pending:Number(BigInt(pending))};};
const show=(label,a)=>console.log(`${label} ${a.address}  잔액 ${formatVoucherAmount(a.balance)} IEUM  nonce ${a.latest}${a.pending!==a.latest?` (대기 ${a.pending-a.latest})`:''}`);

const height=Number(BigInt(await call('eth_blockNumber',[])));
const quote=await call('ieum_feeQuote',[{}]).catch(()=>null);
console.log(`블록 높이 ${height}  v12(바이트 요금) ${quote?.active?'켜짐':`높이 ${quote?.activationHeight??100}부터`}`);
const now={pq:await info(pq.address),legacy:legacy?await info(legacy):null};
show('새 ieum1 지급 지갑',now.pq);if(now.legacy)show('옛 0x 지급 지갑  ',now.legacy);
const alias=pqEvmAlias(pq.address),aliasBalance=BigInt(await call('eth_getBalance',[alias,'latest']));
console.log(`계약용 0x 주소     ${alias}  쌓인 잔액 ${formatVoucherAmount(aliasBalance)} IEUM${aliasBalance>0n?' (sweep으로 합칠 수 있음)':''}`);

if(command==='sweep'){
  if(aliasBalance===0n){console.log('합칠 잔액이 없습니다.');process.exit(0);}
  console.log(`계획: 계약용 주소의 ${formatVoucherAmount(aliasBalance)} IEUM을 ieum1 지급 지갑 잔액으로 합칩니다(빈 계약 거래 1건, 수수료 아주 조금).`);
  if(flag!=='--send'){console.log('합치려면 --send를 붙여 다시 실행하세요.');process.exit(0);}
  const {openPayoutAdmin}=await import('../lib/admin-chain.js');
  const admin=openPayoutAdmin({url,seed});
  const receipt=await admin.lock(()=>admin.sweep());
  console.log(`확정됨 ${receipt.transactionHash}`);
  show('새 ieum1 지급 지갑',await info(pq.address));
  console.log(`계약용 0x 주소 남은 잔액 ${formatVoucherAmount(BigInt(await call('eth_getBalance',[alias,'latest'])))} IEUM`);
  await admin.end();process.exit(0);
}

if(command==='migrate'){
  if(!now.legacy)throw new Error('IEUM_VOUCHER_PRIVATE_KEY가 없어 옮길 옛 지갑이 없습니다.');
  if(now.legacy.pending!==now.legacy.latest)throw new Error('옛 지갑에 아직 확정되지 않은 거래가 있습니다. 확정된 뒤 다시 실행하세요.');
  const fee=quoteFee(await fetchFeeQuote(call,legacy),LEGACY_SIGNATURE_HEX),value=now.legacy.balance-fee;
  if(value<=0n){console.log('옮길 잔액이 없습니다.');process.exit(0);}
  console.log(`계획: ${formatVoucherAmount(value)} IEUM → ${pq.address} (수수료 ${formatVoucherAmount(fee)}, nonce ${now.legacy.latest})`);
  if(flag!=='--send'){console.log('보내려면 --send를 붙여 다시 실행하세요.');process.exit(0);}
  const signed=signLegacyToPq(legacyKey,{from:legacy,to:pq.address,value,nonce:now.legacy.latest,fee});
  const returned=await call('ieum_sendSignedTransaction',[JSON.parse(signed.raw)]);
  if(String(returned).toLowerCase()!==signed.expectedHash.toLowerCase())throw new Error(`노드가 돌려준 해시(${returned})가 예상(${signed.expectedHash})과 다릅니다.`);
  console.log(`제출함 ${signed.expectedHash}`);
  for(let i=0;i<45;i++){await new Promise(r=>setTimeout(r,2000));const receipt=await call('eth_getTransactionReceipt',[signed.expectedHash]).catch(()=>null);if(receipt){console.log(receipt.status==='0x0'?'블록에 들어갔지만 실패했습니다.':'확정됨');show('새 ieum1 지급 지갑',await info(pq.address));show('옛 0x 지급 지갑  ',await info(legacy));process.exit(receipt.status==='0x0'?1:0);}}
  console.log('90초 안에 확정되지 않았습니다. 잠시 뒤 status로 확인하세요.');process.exit(2);
}
