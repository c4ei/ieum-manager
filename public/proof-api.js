// 공증 API·요금제(1.0.0.58, USDT 결제 1.0.0.59, 지갑 바로 결제·충전 잔액 1.0.0.61): 요금제 표, 내 계정(AAH 로그인)·API 키, 웹에서 여러 파일 한 번에 공증.
const $=id=>document.getElementById(id),say=(id,t)=>{$(id).textContent=t;};
const num=n=>Number(n).toLocaleString('ko-KR');
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const show=(id,opt={behavior:'smooth',block:'center'})=>{window.ieumProofTab?.(id);$(id)?.scrollIntoView(opt);};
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
  catch(e){if(e.status===401){$('login').hidden=false;$('account').hidden=true;$('batch-card').hidden=true;$('qbulk-card').hidden=true;$('qwatch-card').hidden=true;$('review-card').hidden=true;$('pay-card').hidden=true;$('login-link').href=`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`;$('qw-pending').hidden=!prefill();return;}throw e;}
  $('login').hidden=true;$('account').hidden=false;$('batch-card').hidden=false;$('qbulk-card').hidden=false;$('qwatch-card').hidden=false;$('review-card').hidden=false;$('pay-card').hidden=false;$('qw-pending').hidden=true;loadJobs();loadWatches();loadReviews();usePrefill();window.ieumFunnel?.('login',true);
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
const planName=p=>({free:'무료',starter:'스타터',business:'비즈니스',enterprise:'엔터프라이즈',qreport:'양자 위험 보고서',creview:'계약 배포 검토',cadvice:'검토 사유·해결안'}[p]||p);
const NET={polygon:'Polygon (USDT)',tron:'Tron (USDT TRC-20)'};
const ledgerName=r=>({deposit:'입금',plan:'요금제 결제',admin:'관리자 조정',report:'보고서 결제',creview:'계약 검토 결제',cadvice:'해결안 결제'}[r]||r);
const PRICE={starter:19,business:99};
function balanceButton(){const need=(PRICE[$('pay-plan').value]||0)*Number($('pay-months').value);$('pay-balance').hidden=!(Number(state?.account?.balance||0)>=need&&need>0);}
$('pay-plan').onchange=$('pay-months').onchange=()=>state&&balanceButton();
$('pay-balance').onclick=async()=>{
  const plan=$('pay-plan').value,months=Number($('pay-months').value);
  if(!confirm('잔액으로 이 요금제를 결제할까요?'))return;
  try{await api('/api/proof/account/orders',{method:'POST',body:JSON.stringify({plan,months,payWith:'balance'})});window.ieumFunnel?.('order');say('pay-msg','잔액으로 결제했어요. 요금제가 켜졌어요.');await account();}
  catch(e){say('pay-msg',e.message);}
};
const orderStatus=s=>({pending:'입금 기다리는 중',paid:'결제 완료',expired:'기한 지남',cancelled:'취소됨'}[s]||s);

// ---------- USDT 결제 ----------
let payTimer=null,shownQr='';
// 지갑 바로 결제: 서버는 키가 없고, 고객 지갑이 USDT transfer(받는 주소, 금액)를 서명해 보냅니다.
const pad64=h=>h.replace(/^0x/,'').toLowerCase().padStart(64,'0');
async function payPolygon(o){
  const eth=window.ethereum;if(!eth)throw new Error('MetaMask 같은 지갑이 필요해요. 휴대폰이면 MetaMask 앱에서 이 페이지를 열어 주세요.');
  const [from]=await eth.request({method:'eth_requestAccounts'});
  try{await eth.request({method:'wallet_switchEthereumChain',params:[{chainId:'0x89'}]});}
  catch(e){if(e.code!==4902)throw e;await eth.request({method:'wallet_addEthereumChain',params:[{chainId:'0x89',chainName:'Polygon',nativeCurrency:{name:'POL',symbol:'POL',decimals:18},rpcUrls:['https://polygon.drpc.org'],blockExplorerUrls:['https://polygonscan.com']}]});}
  const data='0xa9059cbb'+pad64(o.payTo)+pad64(BigInt(o.amountUnits).toString(16));
  return eth.request({method:'eth_sendTransaction',params:[{from,to:o.token,data}]});
}
async function payTron(o){
  if(window.tronLink?.request)await window.tronLink.request({method:'tron_requestAccounts'});
  const tw=window.tronWeb;if(!tw?.defaultAddress?.base58)throw new Error('TronLink가 필요해요. TronLink 앱이나 확장에서 이 페이지를 열고 잠금을 풀어 주세요.');
  const c=await tw.contract().at(o.token);return c.transfer(o.payTo,o.amountUnits).send({feeLimit:100_000_000});
}
$('po-wallet').onclick=async()=>{
  const o=(state?.orders||[]).find(x=>x.status==='pending');if(!o)return;
  $('po-wallet').disabled=true;say('po-wallet-msg','지갑에서 확인해 주세요…');
  try{const tx=await(o.network==='tron'?payTron(o):payPolygon(o));say('po-wallet-msg',`보냈어요. 블록에서 확인되면(1~2분) 자동으로 요금제가 켜져요. 거래 ${String(tx).slice(0,14)}…`);}
  catch(e){say('po-wallet-msg',e?.code===4001||/reject|cancel|denied/i.test(e?.message||e)?'지갑에서 취소했어요.':(e?.message||String(e)).slice(0,160));}
  finally{$('po-wallet').disabled=false;}
};
function renderPay(){
  const nets=state.payments||[];$('pay-off').hidden=nets.length>0;$('pay-form').hidden=!nets.length;
  say('balance',state.account.balance||'0');balanceButton();
  $('ledger').replaceChildren(...(state.ledger?.length?state.ledger.map(l=>el('li',{},el('b',{},`${l.sign}${l.delta} USDT`),' ',
    el('span',{className:'muted'},ledgerName(l.reason),' · ',`잔액 ${l.balance} USDT`,' · '+when(l.at)))):[el('li',{className:'muted'},'아직 잔액 내역이 없어요.')]));
  const sel=$('pay-network');if(sel.options.length!==nets.length)sel.replaceChildren(...nets.map(n=>el('option',{value:n},NET[n]||n)));
  const open=(state.orders||[]).find(o=>o.status==='pending');showOrder(open||null);
  $('orders').replaceChildren(...(state.orders||[]).filter(o=>o!==open&&o.status!=='cancelled').slice(0,5).map(o=>el('li',{},el('b',{},planName(o.plan)),' ',
    el('span',{className:'muted'},o.plan==='qreport'?'PDF':['creview','cadvice'].includes(o.plan)?'1건':`${o.months}개월`,` · ${o.price||o.amount} USDT · `,o.network==='balance'?'잔액 결제':orderStatus(o.status),' · '+when(o.createdAt)),' ',
    o.txUrl?el('a',{href:o.txUrl,target:'_blank',rel:'noopener'},'거래 보기'):null)));
}
function showOrder(o){
  clearTimeout(payTimer);$('pay-order').hidden=!o;if(!o)return;
  say('po-network',NET[o.network]||o.network);say('po-to',o.payTo);say('po-amount',o.amount);say('po-token',o.token);say('po-price',o.price||o.amount);
  if(shownQr!==o.id+o.amount){shownQr=o.id+o.amount;$('po-qr').src=`/api/proof/account/orders/${o.id}/qr?a=${o.amountUnits}`;}
  say('po-qr-note',o.network==='tron'?'휴대폰 지갑 앱으로 찍으면 받는 주소가 들어가요. 금액은 위 보낼 금액을 넣어 주세요.':'휴대폰 지갑 앱으로 찍으면 결제 화면이 열려요.');
  $('po-wallet').textContent=o.network==='tron'?'TronLink로 바로 결제':'MetaMask로 바로 결제';
  const mobile=/Android|iPhone|iPad/i.test(navigator.userAgent);
  $('po-app').hidden=!(o.network==='polygon'&&mobile&&!window.ethereum);$('po-app').href=`https://metamask.app.link/dapp/${location.host}${location.pathname}`;
  $('po-status').replaceChildren(orderStatus(o.status));say('po-expires',when(o.expiresAt));
  $('po-cancel').hidden=o.status!=='pending';
  if(o.status==='pending')payTimer=setTimeout(async()=>{try{const d=await api(`/api/proof/account/orders/${o.id}`);if(d.order.status==='pending'){state.orders=[d.order,...state.orders.filter(x=>x.id!==d.order.id)];if(d.order.amount!==o.amount)say('pay-msg','일부가 들어왔어요. 남은 금액을 다시 보내 주세요.');showOrder(d.order);}else{say('pay-msg',d.order.status==='paid'?'결제를 확인했어요. 요금제가 켜졌어요.':orderStatus(d.order.status));await account();}}catch{showOrder(o);}},15000);
}
$('pay-go').onclick=async()=>{
  $('pay-go').disabled=true;say('pay-msg','');
  try{const d=await api('/api/proof/account/orders',{method:'POST',body:JSON.stringify({plan:$('pay-plan').value,months:Number($('pay-months').value),network:$('pay-network').value})});
    window.ieumFunnel?.('order');state.orders=[d.order,...(state.orders||[]).filter(o=>o.status!=='pending')];renderPay();show('pay-order');}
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

// ---------- 양자 위험 일괄 확인(1.0.0.64) ----------
const RISK={high:'높음',medium:'보통',low:'낮음',none:'걸린 돈 없음',unknown:'판단 불가'};
const JOB={queued:'대기 중',running:'확인 중',done:'완료'};
let jobTimer=null;
const countAddr=()=>{const n=new Set($('qb-input').value.split(/[\s,;]+/).map(x=>x.trim()).filter(Boolean)).size;say('qb-count',n?`${num(n)}개 주소`:'');};
$('qb-input').oninput=countAddr;
async function loadJobs(){
  clearTimeout(jobTimer);
  try{
    const d=await api('/api/proof/account/quantum/jobs');
    $('qb-jobs').replaceChildren(...(d.items.length?d.items.map(j=>{
      const bar=el('div',{className:'qb-bar'},el('i'));bar.firstChild.style.width=`${j.total?Math.round(j.done/j.total*100):0}%`;
      const sum=el('p',{className:'qb-sum muted'},...Object.entries(RISK).filter(([k])=>j.summary?.[k]).flatMap(([k,v])=>[el('b',{},v),`${num(j.summary[k])} `]));
      return el('li',{},el('b',{},j.label||when(j.createdAt)),' ',el('span',{className:'muted'},JOB[j.status]||j.status,` · ${num(j.done)}/${num(j.total)}`),' ',
        j.status==='done'?el('a',{href:`/api/proof/account/quantum/jobs/${j.id}?format=csv`},'CSV 받기'):null,bar,sum,
        j.status==='done'?reportRow(j):null);
    }):[el('li',{className:'muted'},'아직 일괄 확인한 작업이 없어요.')]));
    if(d.items.some(j=>j.status!=='done'))jobTimer=setTimeout(loadJobs,5000);
  }catch(e){say('qb-msg',e.message);}
}
// 양자 위험 보고서 PDF(1.0.0.67): 결제 전에는 결제 버튼, 결제 뒤에는 한국어·영어 PDF 받기
function reportRow(j){
  const base=`/api/proof/account/quantum/jobs/${j.id}/report`;
  if(j.reportPaid)return el('p',{className:'qb-report'},el('b',{},'PDF 보고서'),' ',el('a',{href:`${base}?lang=ko`},'한국어'),' · ',el('a',{href:`${base}?lang=en`},'English'));
  return el('p',{className:'qb-report'},el('button',{type:'button',className:'ghost small',textContent:`PDF 보고서 만들기 · ${j.reportPrice} USDT`,onclick:()=>buyReport(j)}));
}
async function buyReport(j){
  say('qb-msg','');
  try{
    const network=$('pay-network')?.value||'polygon';
    const d=await api(`/api/proof/account/quantum/jobs/${j.id}/report`,{method:'POST',body:JSON.stringify({network})});
    window.ieumFunnel?.('order');
    if(d.paid){say('qb-msg','결제했어요. 이제 PDF를 받을 수 있어요.');await account();return;}
    state.orders=[d.order,...(state.orders||[]).filter(o=>o.status!=='pending')];renderPay();
    say('qb-msg','아래 결제 칸의 금액을 보내면 보고서가 열려요. 잔액이 있으면 그만큼 빼고 보낼 금액을 정했어요.');
    show('pay-order');
  }catch(e){say('qb-msg',e.message);}
}
$('qb-go').onclick=async()=>{
  const addresses=$('qb-input').value;if(!addresses.trim())return;
  $('qb-go').disabled=true;say('qb-msg','');
  try{const d=await api('/api/proof/account/quantum/jobs',{method:'POST',body:JSON.stringify({addresses,label:$('qb-label').value.trim()})});
    window.ieumFunnel?.('job');
    say('qb-msg',d.invalid?.length?`${num(d.total)}개를 확인해요. 형식이 맞지 않는 ${num(d.invalid.length)}개는 뺐어요.`:`${num(d.total)}개를 확인해요. 끝나면 CSV로 받을 수 있어요.`);
    $('qb-input').value='';$('qb-label').value='';countAddr();await account();}
  catch(e){say('qb-msg',e.message);}finally{$('qb-go').disabled=false;}
};

// 양자 위험 주소 감시(1.0.0.65)
const WSTATE={active:'감시 중',paused:'멈춤',quota:'한도 부족으로 멈춤'};
const WAPI='/api/proof/account/quantum/watches';
// 양자 위험 확인 결과에서 "이 주소 감시 시작"으로 넘어온 주소(같은 탭 sessionStorage). 채워만 두고 시작은 사용자가 누릅니다.
function prefill(){try{return sessionStorage.getItem('ieum-qw-prefill')||'';}catch{return '';}}
function usePrefill(){
  const a=prefill();if(!a)return;try{sessionStorage.removeItem('ieum-qw-prefill');}catch{}
  $('qw-address').value=a;say('qw-msg','양자 위험 확인에서 가져온 주소예요. "감시 시작"을 누르면 시작해요.');
  show('qwatch-card',{block:'start'});$('qw-go').focus({preventScroll:true});
}
async function loadWatches(){
  try{
    const d=await api(WAPI);
    if(!d.email){$('qw-email').checked=false;$('qw-email').disabled=true;say('qw-email-text','이메일 알림은 지금 쓸 수 없어요 (웹훅을 넣어 주세요)');}
    $('qw-list').replaceChildren(...(d.items.length?d.items.map(w=>{
      const btn=(t,fn)=>el('button',{type:'button',className:'ghost small',textContent:t,onclick:fn});
      const act=async(fn,ok)=>{try{await fn();if(ok)say('qw-msg',ok);await loadWatches();await account();}catch(e){say('qw-msg',e.message);}};
      const risk=w.risk?el('b',{},RISK[w.risk]||w.risk):el('span',{className:'muted'},'첫 확인 대기 중');
      return el('li',{className:'qw-item'},el('b',{},w.label||'이름 없음'),' ',risk,' ',el('span',{className:'muted'},WSTATE[w.status]||w.status),
        el('span',{className:'qw-addr'},w.address),
        el('span',{className:'qw-meta muted'},'잔액',` ${w.balance??'-'} ${w.unit||''} · `,'마지막 확인',` ${w.lastCheckedAt?new Date(w.lastCheckedAt).toLocaleString(window.ieumLocale||'ko-KR'):'-'}`),
        el('span',{className:'qw-meta muted'},'알림',': ',...[w.email?'이메일':null,w.webhook?'웹훅':null].filter(Boolean).flatMap((x,i)=>i?[' + ',x]:[x])),
        w.lastError?el('span',{className:'qw-meta muted'},w.lastError):null,
        el('div',{className:'qw-actions'},
          btn('테스트 알림',()=>act(()=>api(`${WAPI}/${w.id}/test`,{method:'POST'}),'테스트 알림을 보냈어요. 1분 안에 도착해요.')),
          w.status==='active'?btn('멈추기',()=>act(()=>api(`${WAPI}/${w.id}`,{method:'POST',body:JSON.stringify({active:false})}))):btn('다시 시작',()=>act(()=>api(`${WAPI}/${w.id}`,{method:'POST',body:JSON.stringify({active:true})}))),
          btn('지우기',()=>{if(confirm((window.ieumT||(x=>x))('이 주소 감시를 지울까요? 이번 달에 쓴 1건은 돌아오지 않아요.')))act(()=>api(`${WAPI}/${w.id}`,{method:'DELETE'}),'감시를 지웠어요.');})));
    }):[el('li',{className:'muted'},'아직 감시 중인 주소가 없어요.')]));
  }catch(e){say('qw-msg',e.message);}
}
$('qw-go').onclick=async()=>{
  const address=$('qw-address').value.trim();if(!address)return;
  $('qw-go').disabled=true;say('qw-msg','');$('qw-secret').hidden=true;
  try{const d=await api(WAPI,{method:'POST',body:JSON.stringify({address,label:$('qw-label').value.trim(),webhook:$('qw-webhook').value.trim(),email:$('qw-email').checked})});
    window.ieumFunnel?.('watch');say('qw-msg','감시를 시작했어요. 첫 확인은 1분 안에 끝나요.');
    if(d.webhookSecret){$('qw-secret').hidden=false;$('qw-secret').replaceChildren(el('b',{},'웹훅 서명 키 (지금 한 번만 보여 줘요)'),el('br'),el('code',{},d.webhookSecret));}
    $('qw-address').value='';$('qw-label').value='';$('qw-webhook').value='';await loadWatches();await account();}
  catch(e){say('qw-msg',e.message);}finally{$('qw-go').disabled=false;}
};

// ---- 계약 배포 검토(1.0.0.74) ----
const RV_STATUS={unpaid:'결제 전',waiting:'검토 중',approved:'승인됨',rejected:'반려됨'};
async function loadReviews(){
  try{
    const d=await api('/api/proof/account/reviews');
    const pay=async(r,kind)=>{say('rv-msg','');try{const res=await api(`/api/proof/account/reviews/${r.id}/pay`,{method:'POST',body:JSON.stringify({kind,network:$('rv-network').value})});
      window.ieumFunnel?.('order');say('rv-msg',res.paid?'결제했어요.':'결제 주문을 만들었어요. 위 "내 공증 계정"의 결제 안내대로 보내 주세요.');await account();await loadReviews();
      if(!res.paid)show('pay-order');}catch(e){say('rv-msg',e.message);}};
    $('rv-list').replaceChildren(...(d.reviews.length?d.reviews.map(r=>el('li',{className:'rv-item'},
      el('b',{},r.name||'계약'),' ',el('span',{className:'muted'},RV_STATUS[r.status]||r.status,' · '+when(r.createdAt)),
      el('ul',{},...r.reasons.map(x=>el('li',{},el('b',{},x.title),el('br'),x.why,el('br'),el('span',{className:'muted'},'고치는 방법: ',x.fix)))),
      r.status==='unpaid'?el('button',{type:'button',className:'primary',onclick:()=>pay(r,'review')},`검토 결제 (${r.priceUsdt} USDT)`):null,
      r.status==='approved'?el('p',{},'승인됐어요. ',el('a',{href:'/dev'},'개발 놀이터'),'에서 같은 코드를 배포하세요.'):null,
      r.status==='rejected'?el('p',{},el('b',{},'반려 사유: '),r.rejectReason||''):null,
      r.status==='rejected'&&(!r.adviceStatus||r.adviceStatus==='unpaid')?el('button',{type:'button',className:'ghost',onclick:()=>pay(r,'advice')},`쉬운 사유·해결안 받기 (${r.advicePriceUsdt} USDT)`):null,
      r.adviceStatus==='waiting'?el('p',{className:'muted'},'해결안을 쓰고 있어요. 끝나면 여기에 보여 드려요.'):null,
      r.adviceText?el('details',{open:true},el('summary',{},'사유와 해결안'),el('pre',{className:'rv-advice'},r.adviceText)):null)):[el('li',{className:'muted'},'검토 신청이 없어요. 개발 놀이터에서 자동 검사에 걸리면 여기서 결제·확인해요.')]));
  }catch(e){say('rv-msg',e.message);}
}
