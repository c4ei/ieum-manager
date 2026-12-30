// IEUM 안전거래: 서명은 웹 지갑(브라우저)이, 체인 접근은 같은 출처 /rpc 로만 한다. 서버는 조회와 거래 데이터만 만든다.
const {ethers,IeumPQ:PQ}=window;
const GWEI=1_000_000_000n;
const getBal=async a=>BigInt(await provider.send('eth_getBalance',[a,'latest']));
const CHAIN_ID=21004,WALLET_STORE='ieum.webwallet.v1',IDLE_MS=5*60_000;
const $=id=>document.getElementById(id);
const say=(id,t)=>{$(id).textContent=t;};
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n;};
const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}};
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const same=(a,b)=>a&&b&&a.toLowerCase()===b.toLowerCase();
const ieum=v=>`${Number(v).toLocaleString('ko-KR',{maximumFractionDigits:6})} IEUM`;
const provider=new ethers.JsonRpcProvider(`${location.origin}/rpc`,CHAIN_ID,{staticNetwork:true,cacheTimeout:-1});
const api=async path=>{const res=await fetch(path,{credentials:'same-origin'});const body=await res.json().catch(()=>({}));if(!res.ok)throw new Error(body.error||'요청에 실패했어요.');return body;};
const q=o=>new URLSearchParams(Object.entries(o).filter(([,v])=>v!==''&&v!=null)).toString();
// 체인 v12부터 계약 호출은 ieum1(양자내성) 서명만 받습니다. 계약에서 보이는 내 주소는 ieum1 주소의 별칭(0x)입니다.
const aliasOf=a=>{try{return a?PQ.pqEvmAlias(a):'';}catch{return '';}};
const savedAddress=()=>{const s=load(WALLET_STORE,null);return pq?aliasOf(pq.address):aliasOf(s?.pqAddress)||'';};
const legacyAddress=()=>load(WALLET_STORE,null)?.address||'';
function left(iso){
  const ms=new Date(iso)-Date.now();if(ms<=0)return '기한 지남';
  const d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000);
  return d?`${d}일 ${h}시간 남음`:h?`${h}시간 ${m}분 남음`:`${m}분 남음`;
}

let status={enabled:false},deal=null;

// ---------- 지갑 ----------
let wallet=null,pq=null,idle=null,failures=0,lockedUntil=0;
function touch(){if(!wallet||wallet.ext)return;clearTimeout(idle);idle=setTimeout(()=>{wallet=null;pq=null;renderWallet();},IDLE_MS);}
// 이음 지갑 확장(window.ieum)이 있으면 비밀번호 없이 확장 승인 창으로 서명한다. 키는 확장 밖으로 나오지 않는다.
const hasExt=()=>Boolean(window.ieum?.isIeum);
function useExt(address){wallet={ext:true};pq={address};renderWallet();}
async function connectExt(msg){try{const [a]=await window.ieum.request({method:'ieum_requestAccounts'});if(a)useExt(a);}catch(e){if(msg)msg.textContent=e?.code===4001?'확장에서 연결을 거절했어요.':`확장 연결 실패: ${e?.message||e}`;}}
const extButton=msg=>hasExt()?el('button',{type:'button',className:'ghost',textContent:'이음 지갑 확장으로 연결',onclick:()=>connectExt(msg)}):null;
if(hasExt()){window.ieum.request({method:'ieum_accounts'}).then(([a])=>{if(a&&!wallet)useExt(a);}).catch(()=>{});window.ieum.on('accountsChanged',([a])=>{if(wallet?.ext&&!a){wallet=null;pq=null;renderWallet();}});}
function renderWallet(){
  const box=$('wallet-box');box.replaceChildren();const saved=load(WALLET_STORE,null);
  if(!saved?.keystore&&!wallet){const em=el('span',{className:'muted'});box.append(el('p',{},'안전거래를 하려면 웹 지갑이 필요해요. ',el('a',{href:'/wallet'},'웹 지갑 만들기'),' 후 IEUM을 받아 오세요.'),el('div',{className:'row gap'},extButton(em)),em);refreshAll();return;}
  if(wallet){
    box.append(el('p',{},wallet.ext?'확장 지갑 ':'지갑 ',el('code',{},short(pq.address)),' · 계약에서 보이는 주소 ',el('code',{},savedAddress()),' ',el('span',{className:'muted',id:'wallet-balance'},'잔액 확인 중…'),' ',
      el('button',{type:'button',className:'ghost small',textContent:'잠그기',onclick:()=>{wallet=null;pq=null;renderWallet();}})));
    refreshBalance();refreshAll();return;
  }
  const pw=el('input',{type:'password',autocomplete:'current-password',placeholder:'웹 지갑 비밀번호'});
  const msg=el('span',{className:'muted'}),go=el('button',{type:'button',textContent:'지갑 열기'});
  const open=async()=>{
    if(Date.now()<lockedUntil){msg.textContent=`잠시 후 다시 시도해 주세요. (${Math.ceil((lockedUntil-Date.now())/1000)}초)`;return;}
    go.disabled=true;
    try{const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,pw.value,p=>{msg.textContent=`여는 중… ${Math.round(p*100)}%`;});failures=0;
      if(!w.mnemonic?.phrase){msg.textContent='복구 문구가 없는 예전 지갑이라 안전거래를 쓸 수 없어요. 웹 지갑에서 새 지갑으로 옮겨 주세요.';return;}
      wallet=w;pq=PQ.pqAccountFromMnemonic(w.mnemonic.phrase);touch();renderWallet();}
    catch{failures++;if(failures>=5)lockedUntil=Date.now()+30_000*2**Math.min(4,failures-5);msg.textContent='비밀번호가 맞지 않아요.';}
    finally{go.disabled=false;pw.value='';}
  };
  go.onclick=open;pw.onkeydown=e=>{if(e.key==='Enter')open();};
  box.append(el('p',{},'지갑 ',el('code',{},short(saved.pqAddress||saved.address)),' (잠김) · 거래를 만들거나 버튼을 누르려면 열어 주세요.'),el('div',{className:'row gap'},pw,go,extButton(msg)),msg);
  refreshAll();
}
let balanceWei=null;
async function refreshBalance(){
  const bal=$('wallet-balance');if(!bal||!wallet)return;
  try{const [own,al]=await Promise.all([getBal(pq.address),getBal(savedAddress())]);balanceWei=own+al;bal.textContent=`잔액 ${ieum(ethers.formatEther(balanceWei))}`;}
  catch{bal.textContent='잔액을 불러오지 못했어요.';}
  updateCreate();
}
function refreshAll(){updateCreate();renderDeal();}

async function signAndSend(tx,msgId){
  if(!wallet||!pq)throw new Error('먼저 "내 지갑"에서 웹 지갑을 열어 주세요.');touch();
  // ieum1 계정의 PqEvm 거래(체인 v11+). 가스는 별칭 주소로 추정하고, 서명·calldata 바이트 요금만큼 가스를 더 잡는다(웹 지갑과 같은 계산).
  const from=savedAddress(),value=BigInt(tx.value||0),data=tx.data||'0x',req={from,to:tx.to,data,value:ethers.toQuantity(value)};
  let gas;try{gas=BigInt(await provider.send('eth_estimateGas',[req]));}catch(e){throw new Error(`실행할 수 없어요: ${explain(e)}`);}
  const [quote,own,al,nonce]=await Promise.all([provider.send('ieum_feeQuote',[{address:pq.address}]).catch(()=>({})),getBal(pq.address),getBal(from),
    provider.send('eth_getTransactionCount',[pq.address,'pending']).then(n=>Number(BigInt(n)))]);
  const rate=BigInt(quote.baseFeePerByte||GWEI),gasPrice=rate>GWEI?rate:GWEI;
  const byteFee=PQ.quoteFee(quote,PQ.ML_DSA44_SIGNATURE_HEX,BigInt(data.replace(/^0x/,'').length));
  const gasLimit=gas*12n/10n+(byteFee+gasPrice-1n)/gasPrice;
  if(own+al<value+gasLimit*gasPrice)throw new Error(value?'잔액이 부족해요. 맡길 금액과 아주 적은 수수료(IEUM)가 함께 필요해요.':'수수료로 쓸 IEUM이 부족해요.');
  let hash;
  if(wallet.ext){try{hash=await window.ieum.request({method:'ieum_sendTransaction',params:[{to:tx.to,data,value:ethers.toQuantity(value)}]});}catch(e){throw new Error(e?.code===4001?'확장에서 거절했어요.':`거래를 보내지 못했어요: ${e?.message||e}`);}}
  else{const signed=PQ.signPqEvm(pq,{to:tx.to,value:value,nonce,data,gasLimit,gasPrice});
  try{hash=await provider.send('ieum_sendSignedTransaction',[JSON.parse(signed.raw)])||signed.expectedHash;}catch(e){throw new Error(`거래를 보내지 못했어요: ${e?.error?.message||e?.info?.error?.message||e?.shortMessage||'잠시 후 다시 시도해 주세요.'}`);}}
  say(msgId,`보냈어요. 블록에 담기길 기다리는 중… ${short(hash)}`);
  for(let i=0;i<45;i++){await new Promise(r=>setTimeout(r,2000));const receipt=await provider.send('eth_getTransactionReceipt',[hash]).catch(()=>null);
    if(receipt){if(receipt.status!=='0x1')throw new Error('거래가 실패했어요.');refreshBalance();return receipt;}}
  throw new Error(`아직 처리 중이에요. 잠시 후 새로고침해 주세요. (거래 ${short(hash)})`);
}
// 계약 오류 이름을 사람 말로 바꾼다.
const ERRORS={NotAllowed:'이 지갑으로는 할 수 없는 작업이에요.',WrongState:'이미 끝났거나 지금 상태에서는 할 수 없어요. 새로고침해 보세요.',TooEarly:'아직 구매확정 기한 전이에요.',TooLate:'구매확정 기한이 지나 분쟁을 신청할 수 없어요.',BadParty:'판매자·중재자 지갑을 다시 확인해 주세요.',BadDuration:'기한이 올바르지 않아요.',TitleTooLong:'거래 제목이 너무 길어요.',NoValue:'맡길 금액을 넣어 주세요.',BadAmount:'금액이 맡긴 돈보다 커요.',NothingToWithdraw:'찾을 보관금이 없어요.'};
let iface=null;
function explain(e){
  const data=[e?.data,e?.info?.error?.data,e?.error?.data].find(x=>typeof x==='string'&&x.startsWith('0x'));
  if(data&&iface){try{const name=iface.parseError(data)?.name;if(ERRORS[name])return ERRORS[name];}catch{}}
  return e?.shortMessage||e?.message||String(e);
}

// ---------- 새 거래 ----------
let sellerAddress='',sellerTimer=null;
const arbChoice=()=>document.querySelector('input[name=arb]:checked')?.value||'';
function formValues(){return {seller:$('f-seller').value.trim(),title:$('f-title').value.trim(),amount:$('f-amount').value.trim().replace(/,/g,''),days:$('f-days').value,
  arbiter:arbChoice()==='team'?status.arbiter:arbChoice()==='custom'?$('f-arbiter').value.trim():''};}
function updateCreate(){
  const v=formValues(),ok=status.enabled&&wallet&&sellerAddress&&v.title&&/^\d+(\.\d{1,18})?$/.test(v.amount)&&Number(v.amount)>0&&arbChoice()&&(arbChoice()!=='custom'||v.arbiter);
  $('create-btn').disabled=!ok;
  const sum=$('summary');
  if(!sellerAddress||!Number(v.amount)){sum.hidden=true;return;}
  const arb=arbChoice()==='team'?'IEUM 운영팀이 판정':arbChoice()==='custom'?`${v.arbiter||'(입력 필요)'}이(가) 판정`:arbChoice()==='none'?'중재 없음(분쟁 신청 불가)':'(선택 필요)';
  sum.hidden=false;sum.replaceChildren(el('b',{},`${ieum(v.amount)}을(를) 계약에 맡겨요.`),el('br'),
    `받는 사람: ${short(sellerAddress)} · 구매확정 기한: ${v.days}일 · 분쟁: ${arb}`,el('br'),
    el('span',{className:'muted small'},'구매확정을 누르기 전까지 판매자에게 가지 않아요.'));
  if(wallet&&balanceWei!=null&&ethers.parseEther(v.amount)>=balanceWei)$('create-msg').textContent='잔액이 부족해요. 가스로 쓸 IEUM도 조금 남겨 두세요.';
  else if(wallet)$('create-msg').textContent=ok?'':'빈 칸을 채워 주세요.';
}
function checkSeller(){
  clearTimeout(sellerTimer);sellerAddress='';updateCreate();const value=$('f-seller').value.trim();
  if(!value){say('f-seller-msg','');return;}
  sellerTimer=setTimeout(async()=>{
    try{const {address}=await api(`/api/escrow/party?${q({value})}`);
      if(same(address,savedAddress())){say('f-seller-msg','내 지갑 주소예요. 판매자(상대방) 주소를 넣어 주세요.');return;}
      sellerAddress=address;say('f-seller-msg',/\.ieum$/i.test(value)?`✔ ${value} → ${address}`:'✔ 올바른 주소예요.');}
    catch(e){say('f-seller-msg',e.message);}
    updateCreate();
  },400);
}
async function create(ev){
  ev.preventDefault();const v=formValues(),btn=$('create-btn');
  if(!confirm(`${ieum(v.amount)}을(를) 안전거래 계약에 맡길까요?\n판매자: ${sellerAddress}\n구매확정 기한: ${v.days}일`))return;
  btn.disabled=true;
  try{
    const {tx}=await api(`/api/escrow/tx?${q({action:'create',seller:sellerAddress,arbiter:v.arbiter,from:savedAddress()||'',days:v.days,title:v.title,amount:v.amount})}`);
    say('create-msg','거래를 서명하는 중…');
    const receipt=await signAndSend(tx,'create-msg');
    const log=receipt.logs.find(l=>same(l.address,tx.to));const id=log?.topics?.[1]?Number(BigInt(log.topics[1])):0;
    if(id){say('create-msg','거래를 만들었어요! 거래 화면으로 이동해요…');location.href=`/escrow/${id}`;return;}
    say('create-msg','거래를 만들었어요!');loadMine();
  }catch(e){say('create-msg',e.message);}
  finally{updateCreate();}
}

// ---------- 거래 화면 ----------
async function loadDeal(){
  const m=location.pathname.match(/^\/escrow\/(\d+)$/);if(!m)return;
  $('deal').hidden=false;$('create-card').hidden=true;say('deal-msg','거래를 불러오는 중…');
  try{deal=(await api(`/api/escrow/deal/${m[1]}`)).deal;say('deal-msg','');renderDeal();}
  catch(e){say('deal-msg',e.message);}
}
const who=(label,address,me)=>el('div',{},el('span',{},label,...(same(address,me)?[el('i',{className:'role'},'나')]:[])),
  address?el('a',{href:`/address/${address}`,title:address},short(address)):el('b',{},'없음'));
function myRole(){const me=savedAddress();if(!deal||!me)return '';return same(me,deal.buyer)?'buyer':same(me,deal.seller)?'seller':same(me,deal.arbiter)?'arbiter':'';}
function renderDeal(){
  if(!deal)return;const me=savedAddress();
  say('deal-title',`안전거래 #${deal.id}`);say('deal-name',deal.title);
  const st=$('deal-state');st.textContent=deal.claimable?'자동 구매확정 가능':deal.stateLabel;
  st.className=`badge ${deal.state==='funded'?'wait':deal.state==='disputed'?'bad':'ok'}`;
  const cells=[el('div',{},el('span',{},'맡긴 금액'),el('b',{},ieum(deal.amount))),who('구매자',deal.buyer,me),who('판매자',deal.seller,me),who('중재자',deal.arbiter,me),
    el('div',{},el('span',{},'만든 시각'),el('b',{},when(deal.created)))];
  if(deal.open)cells.push(el('div',{},el('span',{},'구매확정 기한'),el('b',{},when(deal.deadline)),el('span',{},deal.state==='disputed'?'분쟁 중이라 멈춤':left(deal.deadline))));
  else cells.push(el('div',{},el('span',{},'끝난 시각'),el('b',{},when(deal.closed))),el('div',{},el('span',{},'결과'),el('b',{},`판매자 ${ieum(deal.toSeller)}`),el('b',{},`구매자 ${ieum(deal.toBuyer)}`)));
  $('deal-grid').replaceChildren(...cells);
  renderActions();
}
function act(label,cls,action,extra,question){
  return el('button',{type:'button',className:cls,textContent:label,onclick:async e=>{
    const params=typeof extra==='function'?extra():extra;if(params===null)return;
    if(question&&!confirm(question))return;
    e.target.disabled=true;
    try{const {tx}=await api(`/api/escrow/tx?${q({action,id:deal.id,...params})}`);say('deal-msg','거래를 서명하는 중…');
      await signAndSend(tx,'deal-msg');await loadDeal();say('deal-msg','처리했어요.');loadMine();}
    catch(err){say('deal-msg',err.message);}
    finally{e.target.disabled=false;}
  }});
}
function renderActions(){
  const box=$('deal-actions'),role=myRole(),hint=t=>el('p',{className:'muted hint'},t);box.replaceChildren();
  if(!deal.open){box.append(hint(deal.state==='released'?'구매확정되어 판매자에게 보냈어요. 거래가 끝났어요.':deal.state==='refunded'?'판매자가 환불해 구매자에게 돌려줬어요.':'중재자가 판정해 나눠 보냈어요.'));return;}
  if(!role){const old=legacyAddress();
    if(old&&[deal.buyer,deal.seller,deal.arbiter].some(a=>same(a,old))){box.append(hint('예전 0x 지갑으로 만든 거래예요. 체인 v12부터 0x 서명 호출이 막혀 이 화면에서 버튼을 쓸 수 없어요. 운영자에게 문의해 주세요.'));return;}
    box.append(hint(savedAddress()?'이 거래의 구매자·판매자·중재자 지갑으로 열면 버튼이 보여요.':'거래 당사자라면 웹 지갑을 열어 주세요.'));return;}
  const row=el('div',{className:'actions'}),lockHint=wallet?null:hint('버튼을 누르기 전에 "내 지갑"에서 지갑을 열어 주세요.');
  if(role==='buyer'){
    row.append(hint(deal.state==='disputed'?'분쟁 중이에요. 중재자 판정을 기다리거나, 원만히 해결됐다면 구매확정을 눌러 주세요.':'물건·서비스를 받았다면 구매확정을 눌러 주세요. 판매자에게 바로 보내지고 되돌릴 수 없어요.'),
      act('구매확정','primary','release',{},`구매확정하면 ${ieum(deal.amount)}이(가) 판매자에게 바로 보내져요. 되돌릴 수 없어요. 진행할까요?`));
    if(deal.state==='funded'&&deal.arbiter&&!deal.claimable)row.append(act('분쟁 신청','warn','dispute',{},'분쟁을 신청하면 자동 구매확정이 멈추고 중재자가 판정해요. 중재자에게 상황을 따로 알려 주세요. 진행할까요?'));
    if(deal.state==='funded'&&!deal.arbiter)row.append(hint('중재자가 없는 거래라 분쟁 신청은 할 수 없어요. 문제가 있으면 판매자에게 환불을 요청하세요.'));
  }
  if(role==='seller'){
    row.append(hint(deal.claimable?'기한이 지났어요. 대금 받기를 누르면 판매자 지갑으로 보내져요.':deal.state==='disputed'?'구매자가 분쟁을 신청했어요. 중재자 판정을 기다리거나 환불할 수 있어요.':'구매자가 대금을 맡겼어요. 물건·서비스를 보내 주세요. 구매확정되면 자동으로 받아요.'));
    if(deal.claimable)row.append(act('대금 받기','primary','claim',{}));
    row.append(act('환불하기','warn','refund',{},`${ieum(deal.amount)}을(를) 구매자에게 전부 돌려줄까요? 되돌릴 수 없어요.`));
    if(deal.state==='funded'){const sel=el('select',{},...[3,7,14,30].map(d=>el('option',{value:d,textContent:`${d}일`})));
      row.append(el('span',{className:'muted'},'기한 늘리기'),sel,act('늘리기','ghost','extend',()=>({more:sel.value})));}
  }
  if(role==='arbiter'){
    if(deal.state!=='disputed')row.append(hint('분쟁이 신청되면 여기서 판정할 수 있어요.'));
    else{const input=el('input',{inputmode:'decimal',placeholder:'판매자 몫'});
      const quick=(t,v)=>el('button',{type:'button',className:'ghost small',textContent:t,onclick:()=>{input.value=v;}});
      row.append(hint(`판매자에게 줄 금액을 정하면 나머지는 구매자에게 돌아가요. (맡긴 금액 ${ieum(deal.amount)})`),
        quick('전액 판매자',deal.amount),quick('반반',String(Number(deal.amount)/2)),quick('전액 구매자','0'),input,
        act('판정하기','primary','resolve',()=>{const v=input.value.trim();if(!/^\d+(\.\d{1,18})?$/.test(v)||Number(v)>Number(deal.amount)){say('deal-msg','판매자 몫을 0 ~ 맡긴 금액 사이로 넣어 주세요.');return null;}return {toSeller:v};},'이대로 판정할까요? 되돌릴 수 없어요.'));}
  }
  box.append(row,...(lockHint?[lockHint]:[]));
}

// ---------- 내 거래 ----------
async function loadMine(){
  const box=$('mine'),address=savedAddress();if(!status.enabled||!address)return;
  box.replaceChildren(el('p',{className:'muted'},'불러오는 중…'));
  try{const r=await api(`/api/escrow/account/${address}`);
    const parts=[];
    if(Number(r.pending)>0)parts.push(el('p',{},`계약에 보관된 금액 ${ieum(r.pending)}이 있어요. `,el('button',{type:'button',className:'primary small',textContent:'보관금 찾기',onclick:async e=>{
      e.target.disabled=true;try{const {tx}=await api('/api/escrow/tx?action=withdraw');await signAndSend(tx,'mine-msg');say('mine-msg','보관금을 받았어요.');loadMine();}catch(err){say('mine-msg',err.message);}finally{e.target.disabled=false;}}})));
    if(!r.items.length)parts.push(el('p',{className:'muted'},'아직 안전거래가 없어요.'));
    else parts.push(el('ul',{className:'proof-list'},...r.items.slice().reverse().map(d=>{
      const role=same(address,d.buyer)?'구매':same(address,d.seller)?'판매':'중재';
      return el('li',{},el('i',{className:'role'},role),' ',el('b',{},d.title||`#${d.id}`),` · ${ieum(d.amount)} · ${d.claimable?'자동 구매확정 가능':d.stateLabel} · `,el('a',{href:`/escrow/${d.id}`},'열기'));})),
      ...(r.total>r.items.length?[el('p',{className:'muted'},`처음 ${r.items.length}건만 보여요. (전체 ${r.total}건)`)]:[]));
    box.replaceChildren(...parts);
  }catch(e){box.replaceChildren(el('p',{className:'muted'},e.message));}
}

async function init(){
  for(const id of ['f-title','f-amount','f-days','f-arbiter'])$(id).addEventListener('input',updateCreate);
  $('f-seller').addEventListener('input',checkSeller);
  for(const r of document.querySelectorAll('input[name=arb]'))r.addEventListener('change',()=>{$('f-arbiter').disabled=arbChoice()!=='custom';updateCreate();});
  $('create').onsubmit=create;$('refresh').onclick=loadMine;
  $('deal-copy').onclick=()=>navigator.clipboard?.writeText(location.href).then(()=>say('deal-msg','링크를 복사했어요. 판매자에게 보내 주세요.'),()=>say('deal-msg',location.href));
  try{status=await api('/api/escrow/status');}catch{status={enabled:false};}
  if(!status.enabled){$('disabled').hidden=false;$('create-card').hidden=true;renderWallet();return;}
  if(status.arbiter){say('arb-team-addr',short(status.arbiter));document.querySelector('input[value=team]').checked=true;}
  else $('arb-team-row').hidden=true;
  iface=new ethers.Interface(Object.entries(ERRORS).map(([n])=>`error ${n}()`));
  renderWallet();
  await Promise.all([loadDeal(),loadMine()]);
  setInterval(()=>{if(deal?.open&&document.visibilityState==='visible')renderDeal();},60_000);
}
init();
