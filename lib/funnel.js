// 사용 흐름 측정(1.0.0.68). 방문 → 확인 → 로그인 → 일괄 확인 → 주문 → 결제 단계별 하루 개수를 출처별로 셉니다.
// 개인정보는 남기지 않습니다: IP·계정·주소를 저장하지 않고, 방문자 구분은 브라우저가 만든 임의 값의 하루 해시만 씁니다.
import {createHash} from 'node:crypto';

export const EVENTS=['view','check','login','job','watch','order','paid'];
export const STEPS=['view','check','login','job','order','paid'];
const PAGES=new Set(['home','check','api','proof','quantum','join','wallet','start','explorer','whitepaper','contracts','vault','other']);

// 짧은 링크: /go/<출처>[/<도착>] → 도착 페이지?utm_source=<출처>. 쓰레드 글·aah.name 링크에 씁니다.
export const GO_TARGETS={check:'/quantum/check',contracts:'/contracts',templates:'/contracts/templates',sample:'/contracts/sample',...Object.fromEntries(['labor','part-time','fixed-term','daily','freelance','sale','loan','repayment','rent','partnership'].map(s=>[`t-${s}`,`/contracts/templates/${s}`])),vault:'/vault','en-check':'/en/quantum/check','ja-check':'/ja/quantum/check','zh-check':'/zh/quantum/check',api:'/proof/api',proof:'/proof',quantum:'/quantum',home:'/',start:'/start.html',explorer:'/explorer',whitepaper:'/whitepaper.html'};
// ?r=high 등 위험도는 양자 위험 확인 화면으로 갈 때만 그대로 넘겨 SNS 미리보기 카드가 그 위험도로 나오게 한다(1.0.0.76).
const SHARE_R=['high','medium','low','none'];
export function goRedirect(pathname,params){
  const m=pathname.match(/^\/go\/([a-z0-9][a-z0-9_-]{0,31})(?:\/([a-z-]{1,16}))?\/?$/i);
  if(!m)return null;
  const target=GO_TARGETS[(m[2]||'check').toLowerCase()];
  if(!target)return null;
  const r=String(params?.get?.('r')||'').toLowerCase();
  return `${target}?utm_source=${m[1].toLowerCase()}${target.endsWith('/quantum/check')&&SHARE_R.includes(r)?`&r=${r}`:''}`;
}

export function normalizeEvent(input){
  const event=String(input?.e||'');if(!EVENTS.includes(event)||event==='paid')return null;
  const vid=String(input?.v||'');if(!/^[A-Za-z0-9_-]{16,64}$/.test(vid))return null;
  const page=PAGES.has(input?.p)?input.p:'other';
  const source=String(input?.s||'direct').toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,32)||'direct';
  return {event,vid,page,source};
}
export const kstDay=(d=new Date())=>new Date(d.getTime()+9*3600_000).toISOString().slice(0,10);

// 한 건을 셉니다. n = 전체, u = 그날 처음 보인 방문자 수.
export async function recordEvent(query,{event,source,page='-',vid=null},now=new Date()){
  const day=kstDay(now);let fresh=0;
  if(vid){const key=createHash('sha256').update(`${day}:${event}:${vid}`).digest('hex').slice(0,32);
    fresh=(await query('INSERT INTO ieum_funnel_seen(day,key) VALUES($1,$2) ON CONFLICT DO NOTHING',[day,key])).rowCount;}
  await query(`INSERT INTO ieum_funnel_daily(day,event,source,page,n,u) VALUES($1,$2,$3,$4,1,$5)
    ON CONFLICT(day,event,source,page) DO UPDATE SET n=ieum_funnel_daily.n+1,u=ieum_funnel_daily.u+$5`,[day,event,source,page,fresh]);
}

// 관리자 보기: 기간 합계(단계·출처별), 일별 추이, 페이지별 방문.
export async function funnelReport(query,days=30){
  days=Math.min(400,Math.max(1,Number(days)||30));
  const since=kstDay(new Date(Date.now()-(days-1)*86400_000));
  const rows=(await query('SELECT day::text,event,source,page,n,u FROM ieum_funnel_daily WHERE day>=$1 ORDER BY day',[since])).rows;
  const steps=Object.fromEntries(STEPS.map(s=>[s,{n:0,u:0}])),sources={},daily={},pages={};
  for(const r of rows){
    const n=Number(r.n),u=Number(r.u);
    if(steps[r.event]){steps[r.event].n+=n;steps[r.event].u+=u;}
    const src=sources[r.source]||=Object.fromEntries(STEPS.map(s=>[s,0]));if(r.event in src)src[r.event]+=r.event==='view'?u:n;
    const d=daily[r.day]||=Object.fromEntries(STEPS.map(s=>[s,0]));if(r.event in d)d[r.event]+=r.event==='view'?u:n;
    if(r.event==='view')pages[r.page]=(pages[r.page]||0)+n;
  }
  return {since,days,steps,sources:Object.entries(sources).map(([source,v])=>({source,...v})).sort((a,b)=>b.view-a.view||b.paid-a.paid),
    daily:Object.entries(daily).map(([day,v])=>({day,...v})),pages};
}
export const purgeFunnel=query=>Promise.all([query("DELETE FROM ieum_funnel_seen WHERE day<current_date-2"),query("DELETE FROM ieum_funnel_daily WHERE day<current_date-400")]);
