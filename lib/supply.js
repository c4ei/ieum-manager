// 체인 ieum_supplyStatus의 Bal_Utong_All은 재단 보유분을 포함한다. 화면의 유통량은 총발행 − 재단 − 잠김으로 계산한다.
export const FOUNDATION_ADDRESS='ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6';

const big=value=>{try{return value==null?null:BigInt(value);}catch{return null;}};

// foundationLocked: 재단 잠금 계약(베스팅)에 든 양. 재단 물량이라 유통량에서 뺍니다.
export function circulatingWei(status={},foundationLocked=0n){
  const total=big(status.Bal_All??status.totalIssued),foundation=big(status.Bal_Foundation),locked=big(status.Bal_Lock_All??status.locked)??0n;
  if(total==null||foundation==null)return big(status.Bal_Utong_All??status.circulating);
  const left=total-foundation-locked-(big(foundationLocked)??0n);
  return left>0n?left:0n;
}

// 공급 구조(백서 "공급 구조"와 같은 값). 탐색기·투명성 화면이 이 값을 쓴다.
export const SUPPLY_PLAN={max:'210000000',foundation:'21000000',carried:'70099.997',nodeRewards:'188929900.003'};
// 탐색기에서 이름표를 붙이는 주소. role은 Top 100·주소 상세의 상태 칸에 쓴다.
export const ADDRESS_LABELS={[FOUNDATION_ADDRESS]:{role:'foundation',label:'재단 물량(10%)'}};
export function addressLabel(address,vesting=process.env.IEUM_FOUNDATION_VESTING){
  const a=String(address||'').toLowerCase();
  if(vesting&&a===String(vesting).trim().toLowerCase())return {role:'foundation-lock',label:'재단 잠금(베스팅)'};
  return ADDRESS_LABELS[a]||null;
}
