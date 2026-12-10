// 체인 ieum_supplyStatus의 Bal_Utong_All은 재단 보유분을 포함한다. 화면의 유통량은 총발행 − 재단 − 잠김으로 계산한다.
export const FOUNDATION_ADDRESS='ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6';

const big=value=>{try{return value==null?null:BigInt(value);}catch{return null;}};

export function circulatingWei(status={}){
  const total=big(status.Bal_All??status.totalIssued),foundation=big(status.Bal_Foundation),locked=big(status.Bal_Lock_All??status.locked)??0n;
  if(total==null||foundation==null)return big(status.Bal_Utong_All??status.circulating);
  const left=total-foundation-locked;
  return left>0n?left:0n;
}
