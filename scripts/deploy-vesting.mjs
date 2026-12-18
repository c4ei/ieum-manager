// 재단 물량 잠금 계약(IeumFoundationVesting) 배포. 매니저 컨테이너 안에서 실행합니다(지급 지갑 키는 화면에 출력하지 않음).
// 배포자는 아무 권한이 없습니다. 받는 주소는 재단 ieum1의 계약용 별칭으로 고정되고, 일정은 배포 때 정해져 바뀌지 않습니다.
//   docker compose exec -u ieum manager node scripts/deploy-vesting.mjs --start 2027-03 --months 36 --dry-run
//   docker compose exec -u ieum manager node scripts/deploy-vesting.mjs --start 2027-03 --months 36
// 리허설: --beneficiary ieum1… 로 다른(시험) 계정을 받는 주소로, --start now+분 형식 대신 --times 유닉스초,유닉스초… 로 일정을 줄 수 있습니다.
import {formatEther,getAddress} from 'ethers';
import {hide,openPayoutAdmin,pqEvmGas} from '../lib/admin-chain.js';
import {FOUNDATION_ADDRESS} from '../lib/supply.js';
import {pqEvmAlias,isPqAddress} from '../lib/pq-payout.js';
import {monthlySchedule,vestingArtifact as art,vestingInterface as I} from '../lib/vesting.js';

const arg=name=>{const i=process.argv.indexOf(`--${name}`);return i>0?process.argv[i+1]:null;};
const dryRun=process.argv.includes('--dry-run');
try{
  const owner=arg('beneficiary')||FOUNDATION_ADDRESS;if(!isPqAddress(owner))throw new Error('받는 계정은 ieum1 주소여야 해요.');
  const beneficiary=getAddress(pqEvmAlias(owner));
  const schedule=arg('times')?arg('times').split(',').map(v=>BigInt(v.trim())):monthlySchedule(arg('start')||'2027-03',arg('months')||36);
  const kst=t=>new Date((Number(t)+9*3600)*1000).toISOString().slice(0,16).replace('T',' ');
  console.log(`받는 계정 ${owner}\n  계약용 별칭(받는 주소) ${beneficiary}\n해제 ${schedule.length}회: ${kst(schedule[0])} ~ ${kst(schedule.at(-1))} (KST)`);
  const data=art.bytecode+I.encodeDeploy([beneficiary,schedule]).slice(2);
  const admin=openPayoutAdmin();
  try{
    const {own}=await admin.balances(),gas=await pqEvmGas(admin.call,{from:admin.address,alias:admin.alias,data});
    console.log(`배포 지갑 ${admin.address} · 잔액 ${formatEther(own)} IEUM · 가스 한도 ${gas.gasLimit} · 최대 ${formatEther(gas.budget)} IEUM`);
    if(dryRun){console.log('--dry-run: 배포하지 않았습니다.');}
    else await admin.lock(async()=>{
      const created=await admin.contract({data});
      const contract=String(created.contractAddress).toLowerCase();
      console.log(`배포 완료: ${contract} (거래 ${created.transactionHash})`);
      console.log(`\n다음: 1) 재단에서 이 주소로 잠글 양을 보냅니다. 2) .env 에 IEUM_FOUNDATION_VESTING=${contract} 를 넣고 docker compose up -d manager`);
    });
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
