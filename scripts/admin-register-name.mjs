// 관리자 무료 등록(예약어·이전 대상·테스트). 매니저 컨테이너 안에서 실행합니다.
//   docker compose exec manager node scripts/admin-register-name.mjs <이름> <소유자 0x 또는 ieum1> [년수=1]
// 지급 지갑(ieum1, IEUM_PAYOUT_PQ_SEED)이 계약 관리자여야 합니다. ieum1 소유자는 계약용 0x 주소로 바꿔 등록합니다.
import {getAddress} from 'ethers';
import {lookupName,namesContract,namesInterface,normalizeName} from '../lib/names.js';
import {isPqAddress,pqEvmAlias} from '../lib/pq-payout.js';
import {hide,openPayoutAdmin} from '../lib/admin-chain.js';

const [rawName,rawOwner,rawYears='1']=process.argv.slice(2);
if(!rawName||!rawOwner){console.error('사용법: node scripts/admin-register-name.mjs <이름> <소유자주소> [년수]');process.exit(1);}
try{
  const contract=namesContract();if(!contract)throw new Error('IEUM_NAMES_CONTRACT 가 필요합니다.');
  const admin=openPayoutAdmin();
  try{
    const name=normalizeName(rawName),years=Number(rawYears);
    const owner=isPqAddress(rawOwner)?getAddress(pqEvmAlias(rawOwner)):getAddress(rawOwner);
    const before=await lookupName(admin.url,contract,name);
    if(!before.valid)throw new Error('이름 규칙(3~32자 소문자·숫자·하이픈)에 맞지 않습니다.');
    if(before.active)throw new Error(`이미 사용 중입니다(소유자 ${before.owner}).`);
    const r=await admin.lock(()=>admin.contract({to:contract,data:namesInterface.encodeFunctionData('adminRegister',[name,owner,years])}));
    const after=await lookupName(admin.url,contract,name);
    console.log(`등록 완료: ${after.fullName} → ${after.address} · 만료 ${after.expiresAt} · 거래 ${r.transactionHash}`);
    console.log('대표 이름(역방향)은 소유자 지갑에서 setPrimary를 호출해야 표시됩니다.');
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
