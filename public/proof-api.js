// 공증 API·요금제(1.0.0.58, USDT 결제 1.0.0.59): 요금제 표, 내 계정(AAH 로그인)·API 키, 웹에서 여러 파일 한 번에 공증.
const $=id=>document.getElementById(id),say=(id,t)=>{$(id).textContent=t;};
const num=n=>Number(n).toLocaleString('ko-KR');
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null));return n;};
async function api(path,options={}){
  const r=await fetch(path,{credentials:'same-origin',...options,headers:{'content-type':'application/json',...(options.headers||{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'요청에 실패했어요.');e.status=r.status;throw e;}return d;
}
let state=null,files=[];

async function plans(){
  const d=await api('/api/proof/v1/plans');$('not-ready').hidden=d.ready;
  $('plans').replaceChildren(...d.plans.map(p=>el('div',{className:`plan${state?.account?.plan===p.id?' current':''}`},
    el('h3',{},p.name),el('p',{className:'price'},p.priceUsdt==null?'문의':p.priceUsdt===0?'무료':`${p.priceUsdt} USDT`),
    el('p',{className:'muted'},p.monthlyQuota==null?'맞춤 한도':`매달 ${num(p.monthlyQuota)}건`))));
}

async function account(){
  try{state=await api('/api/proof/account');}
  catch(e){if(e.status===401){$('login').hidden=false;$('account').hidden=true;$('batch-card').hidden=true;$('login-link').href=`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`;return;}throw e;}
  $('login').hidden=true;$('account').hidden=false;$('batch-card').hidden=false;
  const u=state.usage,plan=state.account.plan;
  $('plan').replaceChildren(planName(plan),...(state.account.planUntil&&plan!=='free'?[' · ','기한',' '+new Date(state.account.planUntil).toLocaleDateString('ko-KR')]:[]));
  say('used',`${num(u.used)} / ${num(u.quota)}`);say('remaining',num(u.remaining));
  $('usage-bar').style.width=`${u.quota?Math.min(100,u.used/u.quota*100):100}%`;
  if(document.activeElement!==$('display-name'))$('display-name').value=state.account.displayName||'';
  $('keys').replaceChildren(...(state.keys.length?state.keys.map(k=>el('li',{},el('code',{},`${k.prefix}…`),' ',el('b',{},k.name||''),' ',
    el('span',{className:'muted'},'만든 시각',' '+when(k.created_at)+' · ','마지막 사용',' '+when(k.last_used_at)),' ',
    el('button',{type:'button',className:'ghost small',textContent:'지우기',onclick:()=>revoke(k.id)}))):[el('li',{className:'muted'},'아직 만든 API 키가 없어요.')]));
  $('recent').replaceChildren(...(state.batches.length?state.batches.map(b=>el('li',{},el('b',{},`${num(b.item_count)}개`),' ',
    el('span',{className:'muted'},when(b.created_at)+' · ',statusName(b.status)),' ',b.tx_hash?el('a',{href:`/tx/${b.tx_hash}`},'거래 보기'):null)):[el('li',{className:'muted'},'아직 공증한 파일이 없어요.')]));
  renderPay();
  plans().catch(()=>{});
}
const planName=p=>({free:'무료',starter:'스타터',business:'비즈니스',enterprise:'엔터프라이즈'}[p]||p);
const NET={polygon:'Polygon (USDT)',tron:'Tron (USDT TRC-20)'};
const orderStatus=s=>({pending:'입금 기다리는 중',paid:'결제 완료',expired:'기한 지남',cancelled:'취소됨'}[s]||s);

// ---------- USDT 결제 ----------
let payTimer=null;
function renderPay(){
  const nets=state.payments||[];$('pay-off').hidden=nets.length>0;$('pay-form').hidden=!nets.length;
  const sel=$('pay-network');if(sel.options.length!==nets.length)sel.replaceChildren(...nets.map(n=>el('option',{value:n},NET[n]||n)));
  const open=(state.orders||[]).find(o=>o.status==='pending');showOrder(open||null);
  $('orders').replaceChildren(...(state.orders||[]).filter(o=>o!==open&&o.status!=='cancelled').slice(0,5).map(o=>el('li',{},el('b',{},planName(o.plan)),' ',
    el('span',{className:'muted'},`${o.months}개월`,` · ${o.amount} USDT · `,orderStatus(o.status),' · '+when(o.createdAt)),' ',
    o.txUrl?el('a',{href:o.txUrl,target:'_blank',rel:'noopener'},'거래 보기'):null)));
}
function showOrder(o){
  clearTimeout(payTimer);$('pay-order').hidden=!o;if(!o)return;
  say('po-network',NET[o.network]||o.network);say('po-to',o.payTo);say('po-amount',o.amount);say('po-token',o.token);
  $('po-status').replaceChildren(orderStatus(o.status));say('po-expires',when(o.expiresAt));
  $('po-cancel').hidden=o.status!=='pending';
  if(o.status==='pending')payTimer=setTimeout(async()=>{try{const d=await api(`/api/proof/account/orders/${o.id}`);if(d.order.status==='pending')showOrder(d.order);else{say('pay-msg',d.order.status==='paid'?'결제를 확인했어요. 요금제가 켜졌어요.':orderStatus(d.order.status));await account();}}catch{showOrder(o);}},15000);
}
$('pay-go').onclick=async()=>{
  $('pay-go').disabled=true;say('pay-msg','');
  try{const d=await api('/api/proof/account/orders',{method:'POST',body:JSON.stringify({plan:$('pay-plan').value,months:Number($('pay-months').value),network:$('pay-network').value})});
    state.orders=[d.order,...(state.orders||[]).filter(o=>o.status!=='pending')];renderPay();$('pay-order').scrollIntoView({behavior:'smooth',block:'center'});}
  catch(e){say('pay-msg',e.message);}finally{$('pay-go').disabled=false;}
};
$('po-cancel').onclick=async()=>{const o=(state.orders||[]).find(x=>x.status==='pending');if(!o)return;try{await api(`/api/proof/account/orders/${o.id}/cancel`,{method:'POST',body:'{}'});await account();}catch(e){say('pay-msg',e.message);}};
const copy=(id,msg)=>navigator.clipboard?.writeText($(id).textContent).then(()=>say('pay-msg',msg),()=>say('pay-msg','복사하지 못했어요. 직접 선택해 주세요.'));
$('po-copy-to').onclick=()=>copy('po-to','주소를 복사했어요.');
$('po-copy-amount').onclick=()=>copy('po-amount','금액을 복사했어요.');

const statusName=s=>({pending:'처리 중',sent:'블록 대기',confirmed:'완료',failed:'실패'}[s]||s);

async function revoke(id){
  if(!confirm('이 API 키를 지울까요? 이 키를 쓰는 프로그램은 더 이상 공증할 수 없어요.'))return;
  try{await api(`/api/proof/account/keys/${id}/revoke`,{method:'POST',body:'{}'});await account();}catch(e){say('key-msg',e.message);}
}
$('new-key').onclick=async()=>{
  try{const d=await api('/api/proof/account/keys',{method:'POST',body:JSON.stringify({name:$('key-name').value.trim()})});
    $('new-key-box').hidden=false;say('new-key-value',d.key);say('key-msg','');$('key-name').value='';await account();}
  catch(e){say('key-msg',e.message);}
};
$('copy-key').onclick=()=>navigator.clipboard?.writeText($('new-key-value').textContent).then(()=>say('key-msg','키를 복사했어요.'),()=>say('key-msg','복사하지 못했어요. 직접 선택해 주세요.'));
$('save-name').onclick=async()=>{try{await api('/api/proof/account/name',{method:'POST',body:JSON.stringify({displayName:$('display-name').value})});say('name-msg','저장했어요.');}catch(e){say('name-msg',e.message);}};

// ---------- 여러 파일 ----------
async function sha256(file){const d=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());return '0x'+[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function addFiles(list){
  const picked=[...list].slice(0,1000-files.length);
  for(const f of picked){
    if(f.size>200*1024*1024){say('batch-msg',`${f.name}: 파일이 너무 커요. (최대 200MB)`);continue;}
    say('batch-msg',`지문을 계산하는 중… (${files.length+1}/${files.length+picked.length})`);
    const hash=await sha256(f);if(!files.some(x=>x.hash===hash))files.push({name:f.name,hash});
  }
  say('batch-msg',`${num(files.length)}개 준비됨`);
  $('batch-list').replaceChildren(...files.map(f=>el('li',{},el('b',{},f.name),' ',el('code',{},f.hash))));
  $('batch-go').disabled=!files.length;
}
$('batch-pick').onclick=()=>$('batch-files').click();
$('batch-files').onchange=e=>addFiles(e.target.files);
const drop=$('batch-drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};drop.ondragleave=()=>drop.classList.remove('over');
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');addFiles(e.dataTransfer.files);};
$('batch-go').onclick=async()=>{
  const keep=$('keep-names').checked;$('batch-go').disabled=true;say('batch-msg','공증 거래를 보내는 중…');
  try{
    let d=await api('/api/proof/account/notarize',{method:'POST',body:JSON.stringify({hashes:files.map(f=>keep?{hash:f.hash,label:f.name}:f.hash)})});
    for(let i=0;i<20&&d.status==='sent';i++){await new Promise(r=>setTimeout(r,1500));d=await api(`/api/proof/account/batches/${d.id}`);}
    showResult(d);files=[];$('batch-list').replaceChildren();say('batch-msg','');await account();
  }catch(e){say('batch-msg',e.message);$('batch-go').disabled=false;}
};
function showResult(d){
  $('batch-result').hidden=false;
  $('batch-summary').replaceChildren(`${num(d.count)}개`,' · ',statusName(d.status),...(d.txHash?[' · ','거래',' '+d.txHash.slice(0,12)+'…']:[]));
  const names=new Map(files.map(f=>[f.hash,f.name]));
  $('batch-done').replaceChildren(...d.items.map(i=>el('li',{},el('b',{},i.label||names.get(i.hash)||''),' ',el('code',{},i.hash),' ',el('a',{href:i.certificate,target:'_blank',rel:'noopener'},'증명서 보기'))));
}

plans().catch(()=>{});account().catch(e=>say('key-msg',e.message));
window.addEventListener('focus',()=>{if(!$('login').hidden)account().catch(()=>{});});
