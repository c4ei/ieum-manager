// 재단 물량 잠금 계약(IeumFoundationVesting) 조회. 주소는 .env 의 IEUM_FOUNDATION_VESTING.
import {readFileSync} from 'node:fs';
import {Interface} from 'ethers';

const ART=JSON.parse(readFileSync(new URL('../contracts/IeumFoundationVesting.json',import.meta.url),'utf8'));
export const vestingInterface=new Interface(ART.abi);
export const vestingArtifact=ART;
export function vestingContract(){const v=String(process.env.IEUM_FOUNDATION_VESTING||'').trim().toLowerCase();return /^0x[0-9a-f]{40}$/.test(v)?v:null;}

// 매달 1일 0시(KST) 해제 시각 n개. start는 'YYYY-MM'.
export function monthlySchedule(start,months){
  const m=String(start).match(/^(\d{4})-(\d{2})$/);if(!m)throw new Error('시작 달은 YYYY-MM 형식이어야 해요.');
  const n=Number(months);if(!Number.isInteger(n)||n<1||n>240)throw new Error('해제 횟수는 1~240이어야 해요.');
  const y=Number(m[1]),mo=Number(m[2])-1;
  return Array.from({length:n},(_,i)=>BigInt(Date.UTC(y+Math.floor((mo+i)/12),(mo+i)%12,1)/1000-9*3600));
}

// 계약 상태: 잔액·잠긴 양·꺼낸 양·일정·다음 해제. 실패하면 null(화면은 "미적용"으로 둡니다).
export async function vestingStatus(call,address=vestingContract()){
  if(!address)return null;
  try{
    const c=async(fn)=>vestingInterface.decodeFunctionResult(fn,await call('eth_call',[{to:address,data:vestingInterface.encodeFunctionData(fn)},'latest']));
    const [balance,[locked],[released],[total],[schedule],[beneficiary]]=await Promise.all([
      call('eth_getBalance',[address,'latest']).then(BigInt),c('lockedAmount'),c('released'),c('totalAllocation'),c('fullSchedule'),c('beneficiary')]);
    const times=schedule.map(Number),now=Math.floor(Date.now()/1000);
    return {address,beneficiary:String(beneficiary).toLowerCase(),balance:balance.toString(),locked:locked.toString(),released:released.toString(),total:total.toString(),
      steps:times.length,first:times[0]??null,last:times.at(-1)??null,next:times.find(t=>t>now)??null,perStep:times.length?(total/BigInt(times.length)).toString():'0'};
  }catch{return null;}
}
