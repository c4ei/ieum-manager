// 공증 API·요금제(1.0.0.58): 요금제 표, 내 계정(AAH 로그인)·API 키, 웹에서 여러 파일 한 번에 공증.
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
  say('plan',{free:'무료',starter:'스타터',business:'비즈니스',enterprise:'엔터프라이즈'}[plan]||plan);
  say('used',`${num(u.used)} / ${num(u.quota)}`);say('remaining',num(u.remaining));
  $('usage-bar').style.width=`${u.quota?Math.min(100,u.used/u.quota*100):100}%`;
  if(document.activeElement!==$('display-name'))$('display-name').value=state.account.displayName||'';
  $('keys').replaceChildren(...(state.keys.length?state.keys.map(k=>el('li',{},el('code',{},`${k.prefix}…`),' ',el('b',{},k.name||''),' ',
    el('span',{className:'muted'},'만든 시각',' '+when(k.created_at)+' · ','마지막 사용',' '+when(k.last_used_at)),' ',
    el('button',{type:'button',className:'ghost small',textContent:'지우기',onclick:()=>revoke(k.id)}))):[el('li',{className:'muted'},'아직 만든 API 키가 없어요.')]));
  $('recent').replaceChildren(...(state.batches.length?state.batches.map(b=>el('li',{},el('b',{},`${num(b.item_count)}개`),' ',
    el('span',{className:'muted'},when(b.created_at)+' · ',statusName(b.status)),' ',b.tx_hash?el('a',{href:`/tx/${b.tx_hash}`},'거래 보기'):null)):[el('li',{className:'muted'},'아직 공증한 파일이 없어요.')]));
  plans().catch(()=>{});
}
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
