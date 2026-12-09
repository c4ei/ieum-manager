// IeumEscrow(안전거래) 계약 배포. 매니저 컨테이너 안에서 실행합니다(지급 지갑 키는 화면에 출력하지 않음).
//   docker compose exec -u ieum manager node scripts/deploy-escrow.mjs --dry-run
//   docker compose exec -u ieum manager node scripts/deploy-escrow.mjs
import {readFileSync} from 'node:fs';
import {formatEther,getAddress} from 'ethers';
import {hide,openPayoutAdmin,pqEvmGas} from '../lib/admin-chain.js';

const dryRun=process.argv.includes('--dry-run');
try{
  const admin=openPayoutAdmin();
  try{
    const art=JSON.parse(readFileSync(new URL('../contracts/IeumEscrow.json',import.meta.url),'utf8'));
    const {own}=await admin.balances(),gas=await pqEvmGas(admin.call,{from:admin.address,alias:admin.alias,data:art.bytecode});
    console.log(`배포 지갑 ${admin.address} · 잔액 ${formatEther(own)} IEUM · 가스 한도 ${gas.gasLimit} · 최대 ${formatEther(gas.budget)} IEUM`);
    if(dryRun){console.log('--dry-run: 배포하지 않았습니다.');}
    else await admin.lock(async()=>{
      const created=await admin.contract({data:art.bytecode});
      const contract=getAddress(created.contractAddress);
      console.log(`배포 완료: ${contract} (거래 ${created.transactionHash})`);
      console.log(`\n다음: .env 에 IEUM_ESCROW_CONTRACT=${contract} (운영팀 중재 지갑이 있으면 IEUM_ESCROW_ARBITER=0x… 도) 를 넣은 뒤 docker compose up -d manager`);
    });
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
