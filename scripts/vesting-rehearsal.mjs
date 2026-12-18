// 재단 잠금 계약 리허설(메인넷, 소액). 매니저 컨테이너 안에서 실행합니다. 재단 키는 쓰지 않습니다.
// 지급 지갑을 받는 계정으로 하는 시험 계약을 배포하고 → 1 IEUM 일반 송금으로 넣고 → 해제 전 꺼내기 실패 확인
// → 1회차(2분 뒤)·2회차(4분 뒤)마다 꺼내서 지급 지갑으로 돌아오는지 확인합니다. 약 5분 걸립니다.
//   docker compose exec -u ieum manager node scripts/vesting-rehearsal.mjs
import {formatEther,getAddress,parseEther} from 'ethers';
import {hide,openPayoutAdmin} from '../lib/admin-chain.js';
import {vestingArtifact as art,vestingInterface as I,vestingStatus} from '../lib/vesting.js';

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const AMOUNT=parseEther(process.argv[2]||'1');
try{
  const admin=openPayoutAdmin();
  try{
    const now=Math.floor(Date.now()/1000),times=[BigInt(now+120),BigInt(now+240)];
    const beneficiary=getAddress(admin.alias);
    const read=async fn=>I.decodeFunctionResult(fn,await admin.call('eth_call',[{to:contract,data:I.encodeFunctionData(fn),from:beneficiary},'latest']))[0];
    let contract;
    await admin.lock(async()=>{
      const r=await admin.contract({data:art.bytecode+I.encodeDeploy([beneficiary,times]).slice(2)});
      contract=String(r.contractAddress).toLowerCase();console.log(`1) 시험 계약 배포 ${contract}`);
      await admin.transfer({to:contract,value:AMOUNT});console.log(`2) 일반 송금으로 ${formatEther(AMOUNT)} IEUM 입금`);
    });
    for(let i=0;i<20&&BigInt(await admin.call('eth_getBalance',[contract,'latest']))<AMOUNT;i++)await sleep(1500);
    console.log(`   계약 잔액 ${formatEther(BigInt(await admin.call('eth_getBalance',[contract,'latest'])))} · 잠긴 양 ${formatEther(await read('lockedAmount'))}`);
    try{await admin.lock(()=>admin.contract({to:contract,data:I.encodeFunctionData('release'),gasLimit:120000n}));console.log('✘ 3) 해제 전인데 꺼내졌습니다(이상)');}
    catch(e){console.log(`3) 해제 전 꺼내기 거절 확인 (${hide(e.message).slice(0,80)})`);}
    for(const [i,t] of times.entries()){
      const wait=Number(t)*1000-Date.now()+5000;if(wait>0){console.log(`   ${Math.ceil(wait/1000)}초 기다립니다…`);await sleep(wait);}
      const before=(await admin.balances()).own;
      await admin.lock(()=>admin.contract({to:contract,data:I.encodeFunctionData('release'),gasLimit:120000n}));
      await sleep(3000);const after=(await admin.balances()).own;
      console.log(`${4+i}) ${i+1}회차 꺼냄: 지급 지갑 잔액 변화 ${formatEther(after-before)} IEUM(수수료 차감) · 꺼낸 누적 ${formatEther(await read('released'))}`);
    }
    const s=await vestingStatus(admin.call,contract.toLowerCase());
    const ok=s&&s.released===AMOUNT.toString()&&BigInt(await admin.call('eth_getBalance',[contract,'latest']))===0n;
    console.log(ok?'✔ 리허설 성공: 입금·잠금·회차별 해제·받는 주소 모두 정상 → Claude에게 알려 주세요':'✘ 리허설 결과가 예상과 다릅니다 → 출력 전체를 Claude에게 보내 주세요');
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
