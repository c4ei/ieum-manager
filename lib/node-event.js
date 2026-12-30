// 첫 외부 노드 이벤트: 노드 적립(웹 출석 적립 제외)을 받은 날이 N일 쌓인 보상 주소 선착순 몇 곳에 IEUM을 보낸다.
// 체인 ieum_accrualOverview(잠긴 적립 상위 주소)를 하루 단위로 기록해, 그날 늘어난 적립에서 출석 적립을 뺀 값이 0보다 크면 "노드 적립일"로 센다.
const big=(v,d)=>{try{const b=BigInt(v);return b>=0n?b:d;}catch{return d;}};
const int=(v,d,min,max)=>{const n=Number.parseInt(v,10);return Number.isFinite(n)&&n>=min&&n<=max?n:d;};

export function nodeEventConfig(env=process.env){
  return {
    enabled:env.IEUM_NODE_EVENT_ENABLED==='1',
    dryRun:env.IEUM_NODE_EVENT_DRY_RUN!=='0',
    amountWei:big(env.IEUM_NODE_EVENT_AMOUNT_WEI??'5000000000000000000',0n),
    cap:int(env.IEUM_NODE_EVENT_CAP??'10',10,0,1000),
    requiredDays:int(env.IEUM_NODE_EVENT_DAYS??'7',7,1,60),
    pollMs:3600_000,
  };
}

/** rows: [{day:'YYYY-MM-DD', locked: bigint, web: bigint}] (한 주소, 날짜 오름차순) → 노드 적립을 받은 날 수 */
export function nodeAccrualDays(rows){
  let days=0,prev=null;
  for(const row of rows){
    if(prev!==null&&row.locked-prev-(row.web||0n)>0n)days++;
    prev=row.locked;
  }
  return days;
}

/** 지급 대상 고르기: 노드 적립일이 기준 이상이고 아직 받지 않은 주소, 적립일 많은 순 → 남은 수량만큼 */
export function pickWinners(candidates,{requiredDays,cap,paid,exclude=new Set()}){
  const left=Math.max(0,cap-paid);
  return candidates
    .filter(c=>c.days>=requiredDays&&!c.claimed&&!exclude.has(c.address))
    .sort((a,b)=>b.days-a.days||a.address.localeCompare(b.address))
    .slice(0,left);
}
