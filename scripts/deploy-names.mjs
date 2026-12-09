// IeumNames 계약 배포. 매니저 컨테이너 안에서 실행합니다(지급 지갑 키는 화면에 출력하지 않음).
//   docker compose exec manager node scripts/deploy-names.mjs --dry-run
//   docker compose exec manager node scripts/deploy-names.mjs --prices 64,16,4,1,0.25   (3·4·5·6·7자 이상, IEUM/년)
// 배포·관리 지갑은 지급 지갑(ieum1)이고, 계약 안에서는 그 계약용 0x 주소(별칭)가 관리자·기본 수령 주소가 됩니다.
import {readFileSync} from 'node:fs';
import {Interface,formatEther,getAddress,parseEther} from 'ethers';
import {hide,openPayoutAdmin,pqEvmGas} from '../lib/admin-chain.js';

const RESERVED=['ieum','aah','admin','root','system','official','support','help','security','wallet','node','validator','manager','explorer','staking'];
const args=process.argv.slice(2),opt=(k,d)=>{const i=args.indexOf(`--${k}`);return i>=0?args[i+1]:d;};
const dryRun=args.includes('--dry-run');
try{
  const admin=openPayoutAdmin();
  try{
    const art=JSON.parse(readFileSync(new URL('../contracts/IeumNames.json',import.meta.url),'utf8')),I=new Interface(art.abi);
    const prices=opt('prices','64,16,4,1,0.25').split(',').map(v=>parseEther(v.trim()));
    if(prices.length!==5)throw new Error('--prices 는 3·4·5·6·7자 이상 5개 값입니다.');
    const treasury=getAddress(opt('treasury',admin.alias));
    const deployData=art.bytecode+I.encodeDeploy([treasury,prices]).slice(2);
    const {own}=await admin.balances(),gas=await pqEvmGas(admin.call,{from:admin.address,alias:admin.alias,data:deployData});
    console.log(`배포 지갑 ${admin.address} (계약용 ${getAddress(admin.alias)}) · 잔액 ${formatEther(own)} IEUM · 가스 한도 ${gas.gasLimit} · 최대 ${formatEther(gas.budget)} IEUM`);
    console.log(`연 등록비(IEUM) ${prices.map(formatEther).join(' / ')} (3·4·5·6·7자+) · 수령 ${treasury}`);
    console.log(`예약어 ${RESERVED.length}개: ${RESERVED.join(', ')}`);
    if(dryRun){console.log('--dry-run: 배포하지 않았습니다.');}
    else await admin.lock(async()=>{
      const created=await admin.contract({data:deployData});
      const contract=getAddress(created.contractAddress);
      console.log(`배포 완료: ${contract} (거래 ${created.transactionHash})`);
      await admin.contract({to:contract,data:I.encodeFunctionData('setReserved',[RESERVED,true])});
      console.log('예약어 등록 완료');
      console.log(`\n다음: .env 의 IEUM_NAMES_CONTRACT=${contract}, IEUM_NAMES_FROM_BLOCK=${Number(BigInt(created.blockNumber))} 로 바꾼 뒤 docker compose up -d manager`);
    });
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
