// AAH → IEUM 이관 청구 지급(1:1). 매니저 컨테이너 안에서 실행합니다.
//   미리보기: docker compose exec -u ieum manager node scripts/aah-migration-pay.mjs
//   지급:     docker compose exec -u ieum manager node scripts/aah-migration-pay.mjs --send [--max 10]
// 지급 지갑(ieum1)에 청구 합계 이상이 있어야 합니다. 지급 전 서명을 스냅샷으로 다시 검증합니다.
import {formatEther} from 'ethers';
import {query} from '../lib/db.js';
import {hide,openPayoutAdmin} from '../lib/admin-chain.js';
import {checkClaim,loadSnapshot} from '../lib/aah-migration.js';

const args=process.argv.slice(2),send=args.includes('--send');
const maxIdx=args.indexOf('--max'),max=maxIdx>=0?Number(args[maxIdx+1]):Infinity;
if(!(max>0))throw new Error('--max 는 1 이상이어야 합니다.');
const snap=loadSnapshot(process.env.AAH_SNAPSHOT_PATH||new URL('../snapshots/aah-snapshot.json',import.meta.url).pathname);
if(!snap){console.error('스냅샷 파일이 없습니다(snapshots/aah-snapshot.json).');process.exit(1);}

const rows=(await query('SELECT * FROM aah_migration_claims WHERE paid_tx IS NULL AND snapshot_height=$1 ORDER BY created_at',[snap.height])).rows;
const ok=[],bad=[];
for(const r of rows){
  // 청구 기한이 지나도 기한 안에 들어온 청구는 지급하므로 now를 청구 시각으로 둡니다.
  try{const c=checkClaim(snap,{aahAddress:r.aah_address,ieumAddress:r.ieum_address,signature:r.signature},new Date(r.updated_at));
    if(c.amountWei!==BigInt(r.amount_wei))throw new Error('금액이 스냅샷과 다릅니다.');ok.push(c);}
  catch(e){bad.push([r.aah_address,e.message]);}
}
const total=ok.reduce((a,c)=>a+c.amountWei,0n);
console.log(`스냅샷 높이 ${snap.height} · 미지급 청구 ${rows.length}건 · 지급 가능 ${ok.length}건 ${formatEther(total)} IEUM`);
for(const [a,why] of bad)console.log(`  ✘ ${a} : ${why}`);
for(const c of ok.slice(0,max===Infinity?ok.length:max))console.log(`  ${c.aahAddress} → ${c.ieumAddress} ${formatEther(c.amountWei)} IEUM`);
if(!send){console.log('미리보기만 했습니다. 지급하려면 --send 를 붙이세요.');process.exit(0);}

const admin=openPayoutAdmin();
try{
  const have=BigInt(await admin.call('eth_getBalance',[admin.address,'latest']));
  const batch=ok.slice(0,max===Infinity?ok.length:max),need=batch.reduce((a,c)=>a+c.amountWei,0n);
  console.log(`지급 지갑 ${admin.address} 잔액 ${formatEther(have)} IEUM · 이번 지급 ${formatEther(need)} IEUM`);
  if(have<=need)throw new Error('지급 지갑 잔액이 부족합니다(수수료 포함). 재단에서 먼저 채워 주세요.');
  await admin.lock(async()=>{
    for(const c of batch){
      const still=(await query('SELECT paid_tx,ieum_address FROM aah_migration_claims WHERE aah_address=$1',[c.aahAddress])).rows[0];
      if(still?.paid_tx||still?.ieum_address!==c.ieumAddress){console.log(`  건너뜀 ${c.aahAddress}(그사이 바뀜)`);continue;}
      const {receipt}=await admin.transfer({to:c.ieumAddress,value:c.amountWei});
      const tx=receipt.transactionHash;
      try{await query('UPDATE aah_migration_claims SET paid_tx=$2,paid_at=now() WHERE aah_address=$1 AND paid_tx IS NULL',[c.aahAddress,tx]);}
      catch(e){console.error(`  ‼ 송금은 됐지만 기록 실패: ${c.aahAddress} 거래 ${tx} — 직접 paid_tx 에 넣어 주세요`);throw e;}
      console.log(`  ✔ ${c.aahAddress} → ${c.ieumAddress} ${formatEther(c.amountWei)} IEUM · ${tx}`);
    }
  });
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exitCode=1;}
finally{await admin.end();}
