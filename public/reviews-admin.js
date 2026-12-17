// 계약 배포 검토 관리자 화면(1.0.0.74): 결제를 마친 검토를 승인·반려하고, 해결안(200 USDT) 요청에 답을 쓴다.
const $=id=>document.getElementById(id);
let token=sessionStorage.getItem('ieum-admin-token')||'';
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null));return n;};
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const STATUS={unpaid:['결제 전',''],waiting:['결정 대기','wait'],approved:['승인','ok'],rejected:['반려','no']};
const ADVICE={unpaid:'해결안 결제 전',waiting:'해결안 작성 대기',done:'해결안 보냄'};
async function api(url,body){
  const r=await fetch(url,{method:body?'POST':'GET',credentials:'same-origin',headers:{'content-type':'application/json',...(token?{authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);return d;
}
function item(r){
  const [label,cls]=STATUS[r.status]||[r.status,''];
  const box=el('div',{className:'rv-item'},
    el('h3',{},r.name||'(이름 없음)',el('span',{className:`rv-tag ${cls}`},label),r.adviceStatus?el('span',{className:`rv-tag ${r.adviceStatus==='waiting'?'wait':''}`},ADVICE[r.adviceStatus]):null),
    el('p',{className:'rv-meta'},`신청 ${r.owner} · ${r.lang==='ieum'?'이음 스크립트':'Solidity'} · 생성 코드 ${r.codeSize.toLocaleString()} B · 결제 ${when(r.paidAt)}`),
    el('p',{className:'rv-meta'},'코드 해시 ',el('code',{},r.codeHash),r.deployer?[' · 배포 주소 ',el('code',{},r.deployer)].flat():null),
    el('b',{},'자동 검사 사유'),el('ul',{},...r.reasons.map(x=>el('li',{},el('b',{},x.title),` — ${x.why}`))),
    r.source?el('details',{},el('summary',{},'소스 보기'),el('pre',{},r.source)):el('p',{className:'muted'},'소스 없음(바이트코드만)'),
    r.rejectReason?el('p',{},el('b',{},'반려 사유: '),r.rejectReason):null);
  const msg=el('span',{className:'muted'});
  if(r.status==='waiting'){
    const reason=el('textarea',{placeholder:'반려 사유(쉽게, 한두 문장). 승인할 때는 비워 둬도 돼요.'});
    const act=async action=>{try{await api(`/api/admin/contract-reviews/${r.id}`,{action,reason:reason.value});load();}catch(e){msg.textContent=e.message;}};
    box.append(reason,el('div',{className:'rv-actions'},el('button',{type:'button',className:'primary',textContent:'승인',onclick:()=>act('approve')}),el('button',{type:'button',textContent:'반려',onclick:()=>act('reject')}),msg));
  }
  if(r.adviceStatus==='waiting'){
    const text=el('textarea',{placeholder:'쉬운 사유와 해결안(고친 코드 예시 포함 가능). 신청자에게 그대로 보여요.'});
    box.append(el('b',{},'해결안 작성 (200 USDT 결제됨)'),text,el('div',{className:'rv-actions'},el('button',{type:'button',className:'primary',textContent:'해결안 보내기',onclick:async()=>{try{await api(`/api/admin/contract-reviews/${r.id}/advice`,{text:text.value});load();}catch(e){msg.textContent=e.message;}}}),msg));
  }
  if(r.adviceText&&r.adviceStatus==='done')box.append(el('details',{},el('summary',{},'보낸 해결안'),el('pre',{},r.adviceText)));
  return box;
}
async function load(){
  token=$('admin-token').value.trim()||token;if(token)sessionStorage.setItem('ieum-admin-token',token);
  $('msg').textContent='불러오는 중…';
  try{const d=await api('/api/admin/contract-reviews');$('list').replaceChildren(...(d.reviews.length?d.reviews.map(item):[el('p',{className:'muted'},'검토할 계약이 없어요.')]));
    const wait=d.reviews.filter(r=>r.status==='waiting'||r.adviceStatus==='waiting').length;$('msg').textContent=`대기 ${wait}건 · 전체 ${d.reviews.length}건`;}
  catch(e){$('msg').textContent=e.message;}
}
$('load').onclick=load;load();
