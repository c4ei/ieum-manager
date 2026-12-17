// 사용 흐름 관리자 화면(1.0.0.68)
const $=id=>document.getElementById(id);
let token=sessionStorage.getItem('ieum-admin-token')||'';
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null));return n;};
const num=n=>Number(n||0).toLocaleString('ko-KR');
const STEP={view:'방문자',check:'양자 위험 확인',login:'로그인',job:'일괄 확인',order:'주문',paid:'결제'};
const ORDER=['view','check','login','job','order','paid'];
const SOURCE={direct:'직접·알 수 없음',threads:'쓰레드','aah.name':'aah.name',search:'검색',x:'X(트위터)',meta:'페이스북·인스타',github:'GitHub',share:'결과 공유',badge:'공증 배지','share-x':'결과 공유 · X','share-threads':'결과 공유 · Threads','share-tg':'결과 공유 · 텔레그램','share-copy':'결과 공유 · 링크 복사','share-native':'결과 공유 · 휴대폰 공유'};
async function api(url){const r=await fetch(url,{credentials:'same-origin',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})}}),d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);return d;}
const bar=(value,max)=>{const b=el('div',{className:'fa-bar'},el('i'));b.firstChild.style.width=`${max?Math.round(value/max*100):0}%`;return b;};
const pct=(a,b)=>b?` (${Math.round(a/b*1000)/10}%)`:'';
async function load(){
  $('msg').textContent='불러오는 중…';
  try{
    const d=await api(`/api/admin/funnel?days=${$('days').value}`);
    const val=s=>s==='view'?d.steps.view.u:d.steps[s].n,max=Math.max(1,...ORDER.map(val));
    $('steps').replaceChildren(...ORDER.map((s,i)=>el('div',{className:'fa-step'},el('b',{},STEP[s]),bar(val(s),max),el('span',{},num(val(s)),i?pct(val(s),val(ORDER[i-1])):''))));
    $('sources').replaceChildren(...(d.sources.length?d.sources.map(r=>el('tr',{},el('td',{},SOURCE[r.source]||r.source),...ORDER.map(s=>el('td',{},num(r[s]))))):[el('tr',{},el('td',{colSpan:7,className:'muted'},'아직 기록이 없어요.'))]));
    $('daily').replaceChildren(...[...d.daily].reverse().map(r=>el('tr',{},el('td',{},r.day),...ORDER.map(s=>el('td',{},num(r[s]))))));
    const pm=Math.max(1,...Object.values(d.pages));
    $('pages').replaceChildren(...Object.entries(d.pages).sort((a,b)=>b[1]-a[1]).map(([p,n])=>el('div',{className:'fa-step'},el('b',{},p),bar(n,pm),el('span',{},num(n)))));
    $('msg').textContent=`${d.since}부터 ${d.days}일`;
  }catch(e){$('msg').textContent=e.message;}
}
const links=[['쓰레드 → 확인기 + 위험 높음 카드','threads/check?r=high'],['쓰레드 → 확인기','threads'],['쓰레드 → 공증 API','threads/api'],['aah.name → 확인기','aah'],['aah.name → 공증 API','aah/api'],['영어권 → 확인기(영문)','threads-en/en-check'],['일본어권 → 확인기(일문)','threads-ja/ja-check'],['중국어권 → 확인기(중문)','threads-zh/zh-check']];
$('links').replaceChildren(...links.map(([label,path])=>{const url=`${location.origin}/go/${path}`;const code=el('code',{},url);
  return el('li',{},el('b',{},label),code,el('button',{type:'button',className:'ghost',textContent:'복사',onclick:()=>navigator.clipboard?.writeText(url).then(()=>{$('msg').textContent='링크를 복사했어요.';})}));}));
$('admin-token').value=token;
$('load').onclick=()=>{token=$('admin-token').value.trim();if(token)sessionStorage.setItem('ieum-admin-token',token);else sessionStorage.removeItem('ieum-admin-token');load();};
$('days').onchange=load;
load();
