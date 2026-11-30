// 투명성 대시보드: 체인 잔액과 DB 지급 기록을 모아 "나간 돈·들어온 돈·남은 재원"을 계산한다.
const WEI=10n**18n;
const big=v=>{try{return BigInt(v??0);}catch{return 0n;}};
export const toIeum=wei=>{const v=big(wei),neg=v<0n,a=neg?-v:v,f=String(a%WEI).padStart(18,'0').slice(0,6).replace(/0+$/,'');return `${neg?'-':''}${a/WEI}${f?`.${f}`:''}`;};

export const PAYOUT_KINDS=[
  {id:'faucet',label:'첫 IEUM (웹 지갑)'},
  {id:'checkin',label:'출석 적립 (잠김)'},
  {id:'trial',label:'첫 체험 캠페인'},
  {id:'voucher',label:'상품권 교환'},
];
export const INCOME_KINDS=[
  {id:'names',label:'이름 사용료 (지급 지갑으로 입금)'},
  {id:'guilds',label:'길드 개설비 (재단)'},
];

// rows: [{kind, day:'YYYY-MM-DD', count, wei}]
export function dailySeries(rows,days=14,today=new Date()){
  const out=[];
  for(let i=days-1;i>=0;i--){
    const d=new Date(today.getTime()+9*3600_000-i*86400_000).toISOString().slice(0,10);
    const day={day:d,total:0n};for(const k of PAYOUT_KINDS)day[k.id]=0n;out.push(day);
  }
  const byDay=new Map(out.map(d=>[d.day,d]));
  for(const r of rows||[]){const d=byDay.get(String(r.day).slice(0,10));if(!d||!(r.kind in d))continue;d[r.kind]+=big(r.wei);d.total+=big(r.wei);}
  return out;
}

export const MIN_SAMPLE_IEUM=100n;
export function buildTransparency({supply=null,wallets={},payouts={},income={},daily=[],participation={},now=new Date(),minSampleWei=MIN_SAMPLE_IEUM*WEI}={}){
  const paidRows=PAYOUT_KINDS.map(k=>({...k,count:Number(payouts[k.id]?.count||0),wei:big(payouts[k.id]?.wei)}));
  const incomeRows=INCOME_KINDS.map(k=>({...k,count:Number(income[k.id]?.count||0),wei:big(income[k.id]?.wei)}));
  const paidTotal=paidRows.reduce((s,r)=>s+r.wei,0n),incomeTotal=incomeRows.reduce((s,r)=>s+r.wei,0n);
  const series=dailySeries(daily,14,now);
  const last7=series.slice(-7).reduce((s,d)=>s+d.total,0n),avgDaily=last7/7n;
  const payout=wallets.payout||null,payoutBal=payout?big(payout.wei):null;
  const runwayDays=payoutBal!=null&&avgDaily>0n?Number(payoutBal/avgDaily):null;
  // 쓰임에서 들어온 돈이 보상으로 나간 돈의 몇 %인지. 100% 미만이면 재단 예산으로 보조하는 단계다.
  const coveragePct=paidTotal>0n?Number(incomeTotal*10000n/paidTotal)/100:null;
  // 지급 합계가 작으면 비율이 우연에 크게 흔들리므로 단계를 매기지 않는다.
  const stage=coveragePct==null?'시작 전':paidTotal<minSampleWei?'초기':coveragePct>=100?'자립':coveragePct>=30?'성장':'보조금';
  const fmt=r=>({id:r.id,label:r.label,count:r.count,ieum:toIeum(r.wei)});
  return {
    generatedAt:now.toISOString(),
    supply,participation,
    wallets:Object.fromEntries(Object.entries(wallets).filter(([,w])=>w).map(([k,w])=>[k,{address:w.address,ieum:toIeum(w.wei)}])),
    payouts:paidRows.map(fmt),paidTotal:toIeum(paidTotal),
    income:incomeRows.map(fmt),incomeTotal:toIeum(incomeTotal),
    coveragePct,stage,minSample:toIeum(minSampleWei),
    last7Days:toIeum(last7),avgDaily:toIeum(avgDaily),runwayDays,
    daily:series.map(d=>({day:d.day,total:toIeum(d.total),...Object.fromEntries(PAYOUT_KINDS.map(k=>[k.id,toIeum(d[k.id])]))})),
  };
}
