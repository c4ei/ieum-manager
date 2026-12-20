// IP별 하루 사용 횟수 제한. 횟수는 DB에 남겨 재시작이나 여러 프로세스에서도 유지한다.
export const QUARANTINE_FACTOR=3;
// 한도가 1인 수도꼭지를 몇 번 더 눌렀다고 같은 IP(집·회사 전체)가 사이트 전체에서 막히지 않게 최소 횟수를 둔다.
export const QUARANTINE_MIN_COUNT=10;
const int=(value,fallback)=>{const n=Number.parseInt(value,10);return Number.isFinite(n)&&n>=0?n:fallback;};
export const kstDay=(now=Date.now())=>new Date(now+9*3600_000).toISOString().slice(0,10);
export function dailyLimits(env=process.env){
  return {'wallet-create':int(env.IEUM_WALLET_CREATE_PER_IP_DAY,5),'rpc-send':int(env.IEUM_RPC_SEND_PER_IP_DAY,100),faucet:int(env.IEUM_FAUCET_PER_IP_DAY,1)};
}
export function judge(count,limit){
  return {count,limit,allowed:count<=limit,remaining:Math.max(0,limit-count),quarantine:count>=Math.max(QUARANTINE_MIN_COUNT,limit*QUARANTINE_FACTOR)};
}
export async function consumeDaily(query,ip,kind,limit,now=Date.now()){
  const r=await query(`INSERT INTO ieum_ip_daily_usage(ip,kind,day,count) VALUES($1,$2,$3,1)
    ON CONFLICT(ip,kind,day) DO UPDATE SET count=ieum_ip_daily_usage.count+1,updated_at=now() RETURNING count`,[String(ip).slice(0,64),kind,kstDay(now)]);
  return judge(Number(r.rows[0].count),limit);
}
export function quarantineEntry(kind,count,ttlSeconds,now=Date.now()){
  return {score:50,reasons:[`daily-limit:${kind}`],count,createdAt:new Date(now).toISOString(),expiresAt:new Date(now+ttlSeconds*1000).toISOString()};
}

// 달 단위 제한(1.0.0.94 무료 공증). 같은 표를 쓰되 날짜 칸에 그 달의 마지막 날(KST)을 넣어,
// 30일 지난 행을 지우는 정리 작업에도 이번 달 기록이 남게 한다.
export function monthlyLimits(env=process.env){return {'free-proof':int(env.IEUM_FREE_PROOF_PER_IP_MONTH,1)};}
export function kstMonthEnd(now=Date.now()){const d=new Date(now+9*3600_000);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).toISOString().slice(0,10);}
export async function consumeMonthly(query,ip,kind,limit,now=Date.now()){
  const r=await query(`INSERT INTO ieum_ip_daily_usage(ip,kind,day,count) VALUES($1,$2,$3,1)
    ON CONFLICT(ip,kind,day) DO UPDATE SET count=ieum_ip_daily_usage.count+1,updated_at=now() RETURNING count`,[String(ip).slice(0,64),`${kind}:month`,kstMonthEnd(now)]);
  const count=Number(r.rows[0].count);return {count,limit,allowed:count<=limit,remaining:Math.max(0,limit-count)};
}
