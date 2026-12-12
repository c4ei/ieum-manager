const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const num=v=>Number(v||0);
const nice=v=>v==null?'-':num(v).toLocaleString('ko-KR',{maximumFractionDigits:4});
const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'';
const KINDS=[['faucet','첫 IEUM'],['checkin','출석 적립'],['trial','첫 체험'],['voucher','상품권']];

function tile(label,value,extra){const t=el('div','tile');t.append(el('span','',label),el('b','',value));if(extra)t.append(extra);return t;}
function rows(body,list){body.replaceChildren();for(const r of list){const tr=el('tr');tr.append(el('td','',r.label),el('td','',r.count?r.count.toLocaleString('ko-KR'):'-'),el('td','',nice(r.ieum)));body.append(tr);}}
function addrLink(a){const l=el('a','',short(a));l.href=`/address/${a}`;l.title=a;return l;}

function render(d){
  // 날짜와 문구를 나눠 두면 다국어 사전이 문구만 바꿀 수 있어요.
  const stamp=document.createElement('span');stamp.textContent='기준 · 1분마다 갱신';$('stamp').replaceChildren(new Date(d.generatedAt).toLocaleString('ko-KR'),' ',stamp);
  const st=$('stage');st.textContent=d.stage;st.className=`pill s-${d.stage}`;
  const pct=d.coveragePct;$('coverage-bar').style.width=`${Math.min(100,pct??0)}%`;
  $('coverage-text').textContent=pct==null?'아직 보상 지급 기록이 없어요.':`쓰임에서 들어온 돈 ${nice(d.incomeTotal)} IEUM은 보상으로 나간 돈 ${nice(d.paidTotal)} IEUM의 ${pct}%예요.${d.stage==='초기'?` 보상 지급이 ${nice(d.minSample)} IEUM을 넘을 때까지는 비율이 크게 흔들려서 단계를 매기지 않아요.`:''}`;

  const s=d.supply;$('supply').replaceChildren(...(s?[tile('총발행',`${nice(s.total)} IEUM`),...(s.foundation!=null?[tile('재단 보유',`${nice(s.foundation)} IEUM`)]:[]),tile('유통 (총발행 − 재단 − 잠김)',`${nice(s.circulating)} IEUM`),tile('잠김',`${nice(s.locked)} IEUM`)]:[el('p','muted','체인 공급량을 불러오지 못했어요.')]));
  rows($('payouts'),d.payouts);$('paid-total').textContent=nice(d.paidTotal);
  rows($('income'),d.income);$('income-total').textContent=nice(d.incomeTotal);

  $('legend').replaceChildren(...KINDS.map(([k,l])=>el('span',`k-${k}`,l)));
  const max=Math.max(...d.daily.map(x=>num(x.total)),0);const chart=$('chart');chart.replaceChildren();
  for(const day of d.daily){
    const col=el('div','col');col.title=`${day.day}: ${nice(day.total)} IEUM`;
    for(const [k] of KINDS){const v=num(day[k]);if(!v)continue;const i=el('i',`k-${k}`);i.style.height=`${max?v/max*100:0}%`;col.append(i);}
    col.append(el('em','',day.day.slice(5)));chart.append(col);
  }
  $('last7').textContent=nice(d.last7Days);$('avg').textContent=nice(d.avgDaily);

  const w=d.wallets||{},labels={payout:'지급 지갑 (보상 재원·이름 사용료 수령)',foundation:'재단 지갑'};
  $('wallets').replaceChildren(...Object.entries(labels).filter(([k])=>w[k]).map(([k,l])=>tile(l,`${nice(w[k].ieum)} IEUM`,addrLink(w[k].address))));
  $('runway').textContent=d.runwayDays==null?'최근 7일 지급이 없어 남은 기간을 계산하지 않았어요.':`최근 7일 속도라면 지급 지갑으로 약 ${d.runwayDays.toLocaleString('ko-KR')}일 더 보상을 줄 수 있어요. 쓰임 수입이 늘수록 길어져요.`;

  const p=d.participation||{};
  $('participation').replaceChildren(tile('웹 지갑',nice(p.webWallets)),tile('첫 IEUM 받은 지갑',nice(p.faucetClaims)),tile('출석한 주소',nice(p.checkinAddresses)));
}

async function load(){
  try{const r=await fetch('/api/transparency');const d=await r.json();if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);render(d);}
  catch(e){$('stamp').textContent=`불러오지 못했어요: ${e.message}`;}
}
load();setInterval(load,60_000);
