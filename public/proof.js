// IEUM 파일 공증: 파일 지문(SHA-256)은 브라우저에서 계산하고, 서명은 웹 지갑으로, 체인 접근은 같은 출처 /rpc 로만 한다.
const {ethers,IeumPQ:PQ}=window;
const GWEI=1_000_000_000n;
const getBal=async a=>BigInt(await provider.send('eth_getBalance',[a,'latest']));
const CHAIN_ID=21004,WALLET_STORE='ieum.webwallet.v1',LABEL_STORE='ieum.proof.labels.v1',IDLE_MS=5*60_000,MAX_BYTES=200*1024*1024;
const $=id=>document.getElementById(id);
const say=(id,t)=>{$(id).textContent=t;};
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n;};
const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const size=n=>n<1024?`${n} B`:n<1048576?`${(n/1024).toFixed(1)} KB`:`${(n/1048576).toFixed(1)} MB`;
const same=(a,b)=>a&&b&&a.toLowerCase()===b.toLowerCase();
const provider=new ethers.JsonRpcProvider(`${location.origin}/rpc`,CHAIN_ID,{staticNetwork:true,cacheTimeout:-1});
const api=async path=>{const res=await fetch(path,{credentials:'same-origin'});const body=await res.json().catch(()=>({}));if(!res.ok)throw new Error(body.error||'요청에 실패했어요.');return body;};
// 체인 v12부터 계약 호출은 ieum1(양자내성) 서명만 받습니다. 공증자 주소는 ieum1 주소의 별칭(0x)입니다.
const aliasOf=a=>{try{return a?PQ.pqEvmAlias(a):'';}catch{return '';}};
const savedAddress=()=>{const s=load(WALLET_STORE,null);return pq?aliasOf(pq.address):aliasOf(s?.pqAddress)||s?.address||'';};
const labelOf=hash=>load(LABEL_STORE,{})[hash?.toLowerCase()]||'';
function remember(hash,name){const all=load(LABEL_STORE,{});all[hash.toLowerCase()]=String(name).slice(0,120);save(LABEL_STORE,all);}

let enabled=false,file=null,cert=null;

// ---------- 파일 지문 ----------
async function fingerprint(f){
  if(f.size>MAX_BYTES)throw new Error(`파일이 너무 커요. (${size(f.size)}, 최대 200MB)`);
  if(!crypto?.subtle)throw new Error('이 브라우저는 지문 계산을 지원하지 않아요. 최신 브라우저로 열어 주세요.');
  const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
  return '0x'+[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function bindDrop(zone,input,pick,onFile){
  pick.onclick=()=>input.click();
  input.onchange=()=>{if(input.files[0])onFile(input.files[0]);input.value='';};
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
  zone.ondragleave=()=>zone.classList.remove('over');
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');const f=e.dataTransfer.files[0];if(f)onFile(f);};
}

async function chooseFile(f){
  $('picked').hidden=true;$('lookup').hidden=true;file=null;updateButton();
  say('file-msg','지문을 계산하는 중…');
  try{
    const hash=await fingerprint(f);file={name:f.name,size:f.size,hash,mine:false};
    say('file-name',f.name);say('file-size',size(f.size));say('file-hash',hash);$('picked').hidden=false;say('file-msg','');
    await lookup();
  }catch(e){say('file-msg',e.message);}
}

// ---------- 기록 표시 ----------
function stateText(item){return item.revokedAt?'철회됨':item.valid?'유효':'만료됨';}
function itemRow(item,first){
  const who=el('span',{},el('code',{title:item.attester},short(item.attester)),item.issuer?el('span',{className:'issuer'},` ✔ ${item.issuer}`):null);
  return el('li',{className:first?'first':''},
    first?el('span',{},'최초 공증 · '):null,`${when(item.time)} · `,who,` · ${stateText(item)} · `,
    el('a',{href:`/proof/${item.uid}`},'증명서 보기'));
}
async function lookup(){
  if(!file||!enabled)return;
  const body=$('lookup-body');body.replaceChildren(el('p',{className:'muted'},'공증 기록을 찾는 중…'));$('lookup').hidden=false;
  try{
    const r=await api(`/api/proof/hash/${file.hash}`);
    file.mine=r.items.some(i=>same(i.attester,savedAddress())&&i.valid);
    if(!r.items.length)body.replaceChildren(el('p',{},el('b',{},'아직 아무도 공증하지 않은 파일이에요.'),' 지금 공증하면 가장 먼저 기록돼요.'));
    else body.replaceChildren(el('p',{},`이 파일은 이미 ${r.total}번 공증됐어요.`),
      el('ul',{className:'proof-list'},...r.items.map((it,i)=>itemRow(it,i===0))),
      ...(file.mine?[el('p',{className:'muted'},'내 지갑으로 이미 공증한 파일이라 다시 공증할 필요가 없어요.')]:[]));
    // 공증 API로 묶어서 공증한 기록(머클 증명)도 함께 보여 줍니다.
    const batch=await api(`/api/proof/v1/verify/${file.hash}`).catch(()=>({records:[]}));
    if(batch.records?.length)body.append(el('p',{},`공증 API 묶음 기록 ${batch.records.length}건 · `,el('a',{href:`/proof/cert?hash=${file.hash}&batch=${batch.records[0].batch}`},'증명서 보기')));
  }catch(e){body.replaceChildren(el('p',{className:'muted'},e.message));}
  updateButton();
}

// ---------- 지갑 ----------
let wallet=null,pq=null,idle=null,failures=0,lockedUntil=0;
function touch(){if(!wallet||wallet.ext)return;clearTimeout(idle);idle=setTimeout(()=>{wallet=null;pq=null;renderWallet();},IDLE_MS);}
// 이음 지갑 확장(window.ieum)이 있으면 비밀번호 없이 확장 승인 창으로 서명한다. 키는 확장 밖으로 나오지 않는다.
const hasExt=()=>Boolean(window.ieum?.isIeum);
function useExt(address){wallet={ext:true};pq={address};renderWallet();renderCert();}
async function connectExt(msg){try{const [a]=await window.ieum.request({method:'ieum_requestAccounts'});if(a)useExt(a);}catch(e){if(msg)msg.textContent=e?.code===4001?'확장에서 연결을 거절했어요.':`확장 연결 실패: ${e?.message||e}`;}}
const extButton=msg=>hasExt()?el('button',{type:'button',className:'ghost',textContent:'이음 지갑 확장으로 연결',onclick:()=>connectExt(msg)}):null;
if(hasExt()){window.ieum.request({method:'ieum_accounts'}).then(([a])=>{if(a&&!wallet)useExt(a);}).catch(()=>{});window.ieum.on('accountsChanged',([a])=>{if(wallet?.ext&&!a){wallet=null;pq=null;renderWallet();}});}
function renderWallet(){
  const box=$('wallet-box');box.replaceChildren();const saved=load(WALLET_STORE,null);
  if(!saved?.keystore&&!wallet){const em=el('span',{className:'muted'});box.append(el('p',{},'공증하려면 웹 지갑이 필요해요. ',el('a',{href:'/wallet'},'웹 지갑 만들기'),' 후 첫 IEUM을 조금 받아 오세요.'),el('div',{className:'row gap'},extButton(em)),em);updateButton();return;}
  if(wallet){
    const bal=el('span',{className:'muted',id:'wallet-balance'},'잔액 확인 중…');
    box.append(el('p',{},wallet.ext?'확장 지갑 ':'지갑 ',el('code',{},short(pq.address)),' · 공증자 주소 ',el('code',{},savedAddress()),' ',bal,' ',el('button',{type:'button',className:'ghost small',textContent:'잠그기',onclick:()=>{wallet=null;pq=null;renderWallet();}})));
    refreshBalance();updateButton();return;
  }
  const pw=el('input',{type:'password',autocomplete:'current-password',placeholder:'웹 지갑 비밀번호'});
  const msg=el('span',{className:'muted'});
  const go=el('button',{type:'button',textContent:'지갑 열기'});
  const open=async()=>{
    if(Date.now()<lockedUntil){msg.textContent=`잠시 후 다시 시도해 주세요. (${Math.ceil((lockedUntil-Date.now())/1000)}초)`;return;}
    go.disabled=true;
    try{const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,pw.value,p=>{msg.textContent=`여는 중… ${Math.round(p*100)}%`;});failures=0;
      if(!w.mnemonic?.phrase){msg.textContent='복구 문구가 없는 예전 지갑이라 지갑 공증을 쓸 수 없어요. 아래 "지갑 없이 무료로 공증하기"를 쓰거나 웹 지갑을 새로 만들어 주세요.';return;}
      wallet=w;pq=PQ.pqAccountFromMnemonic(w.mnemonic.phrase);touch();renderWallet();renderCert();}
    catch{failures++;if(failures>=5)lockedUntil=Date.now()+30_000*2**Math.min(4,failures-5);msg.textContent='비밀번호가 맞지 않아요.';}
    finally{go.disabled=false;pw.value='';}
  };
  go.onclick=open;pw.onkeydown=e=>{if(e.key==='Enter')open();};
  box.append(el('p',{},'지갑 ',el('code',{},short(saved.pqAddress||saved.address)),' (잠김)'),el('div',{className:'row gap'},pw,go,extButton(msg)),msg);
  updateButton();
}
async function refreshBalance(){
  const bal=$('wallet-balance');if(!bal||!wallet)return;
  try{const [own,al]=await Promise.all([getBal(pq.address),getBal(savedAddress())]);bal.textContent=`잔액 ${Number(ethers.formatEther(own+al)).toLocaleString('ko-KR',{maximumFractionDigits:6})} IEUM`;}
  catch{bal.textContent='잔액을 불러오지 못했어요.';}
}
let freeReady=false;
function updateButton(){$('notarize').disabled=!(enabled&&file&&wallet&&!file.mine);$('free-notarize').disabled=!(freeReady&&file);}
// 지갑·로그인 없이 무료 공증(1.0.0.94): 지문만 서버로 보내고, 끝나면 증명서로 이동합니다.
async function freeNotarize(){
  if(!file)return;const btn=$('free-notarize');btn.disabled=true;say('free-msg','이음체인에 기록하는 중… (보통 몇 초)');
  try{
    const r=await fetch('/api/proof/free',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({hash:file.hash})});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'공증하지 못했어요. 잠시 후 다시 해 주세요.');
    say('free-msg',d.already?'이미 공증된 파일이에요. 증명서로 이동해요…':'공증 완료! 증명서로 이동해요…');
    setTimeout(()=>{location.href=d.certificate;},600);
  }catch(e){say('free-msg',e.message);btn.disabled=false;}
}

async function signAndSend(tx,msgId){
  if(!wallet||!pq)throw new Error('먼저 3번 칸에서 웹 지갑을 열어 주세요.');touch();
  // ieum1 계정의 PqEvm 거래(체인 v11+). 가스는 별칭 주소로 추정하고 바이트 요금만큼 가스를 더 잡는다(웹 지갑과 같은 계산).
  const from=savedAddress(),data=tx.data||'0x',req={from,to:tx.to,data,value:'0x0'};
  let gas;try{gas=BigInt(await provider.send('eth_estimateGas',[req]));}catch(e){throw new Error(`실행할 수 없어요: ${e?.shortMessage||e?.message||e}`);}
  const [quote,own,al,nonce]=await Promise.all([provider.send('ieum_feeQuote',[{address:pq.address}]).catch(()=>({})),getBal(pq.address),getBal(from),
    provider.send('eth_getTransactionCount',[pq.address,'pending']).then(n=>Number(BigInt(n)))]);
  const rate=BigInt(quote.baseFeePerByte||GWEI),gasPrice=rate>GWEI?rate:GWEI;
  const byteFee=PQ.quoteFee(quote,PQ.ML_DSA44_SIGNATURE_HEX,BigInt(data.replace(/^0x/,'').length));
  const gasLimit=gas*12n/10n+(byteFee+gasPrice-1n)/gasPrice;
  if(own+al<gasLimit*gasPrice)throw new Error('수수료로 쓸 IEUM이 부족해요. 웹 지갑에서 첫 IEUM을 받거나 "지갑 없이 무료로 공증하기"를 써 주세요.');
  let hash;
  if(wallet.ext){try{hash=await window.ieum.request({method:'ieum_sendTransaction',params:[{to:tx.to,data,value:ethers.toQuantity(0n)}]});}catch(e){throw new Error(e?.code===4001?'확장에서 거절했어요.':`거래를 보내지 못했어요: ${e?.message||e}`);}}
  else{const signed=PQ.signPqEvm(pq,{to:tx.to,value:0n,nonce,data,gasLimit,gasPrice});
  try{hash=await provider.send('ieum_sendSignedTransaction',[JSON.parse(signed.raw)])||signed.expectedHash;}catch(e){throw new Error(`거래를 보내지 못했어요: ${e?.error?.message||e?.info?.error?.message||e?.shortMessage||'잠시 후 다시 시도해 주세요.'}`);}}
  say(msgId,`보냈어요. 블록에 담기길 기다리는 중… ${short(hash)}`);
  for(let i=0;i<45;i++){await new Promise(r=>setTimeout(r,2000));const receipt=await provider.send('eth_getTransactionReceipt',[hash]).catch(()=>null);
    if(receipt){if(receipt.status!=='0x1')throw new Error('거래가 실패했어요.');refreshBalance();return receipt;}}
  throw new Error(`아직 처리 중이에요. 잠시 후 새로고침해 주세요. (거래 ${short(hash)})`);
}

async function notarize(){
  if(!file)return;const btn=$('notarize');btn.disabled=true;
  try{
    const {tx}=await api(`/api/proof/tx?action=notarize&value=${file.hash}`);
    say('notarize-msg','공증 거래를 서명하는 중…');
    const receipt=await signAndSend(tx,'notarize-msg');
    const log=receipt.logs.find(l=>same(l.address,tx.to));const uid=log?.topics?.[1];
    remember(file.hash,file.name);
    if(uid){say('notarize-msg','공증 완료! 증명서로 이동해요…');location.href=`/proof/${uid}`;return;}
    say('notarize-msg','공증 완료!');await lookup();await loadMine();
  }catch(e){say('notarize-msg',e.message);}
  finally{updateButton();}
}

// ---------- 증명서 ----------
async function loadCert(){
  const m=location.pathname.match(/^\/proof\/(0x[0-9a-fA-F]{64})$/);if(!m)return;
  $('cert').hidden=false;say('cert-msg','증명서를 불러오는 중…');
  try{cert=(await api(`/api/proof/uid/${m[1]}`)).item;say('cert-msg','');renderCert();}
  catch(e){say('cert-msg',e.message);}
}
function renderCert(){
  if(!cert)return;
  say('cert-kind',cert.kind);say('cert-time',when(cert.time));say('cert-hash',cert.dataHash);say('cert-uid',cert.uid);
  const who=$('cert-who');who.replaceChildren(el('a',{href:`/address/${cert.attester}`,title:cert.attester},short(cert.attester)),...(cert.issuer?[el('span',{className:'issuer'},` ✔ ${cert.issuer}`)]:[]));
  const st=$('cert-state');st.textContent=stateText(cert);st.className=`badge ${cert.valid?'ok':'bad'}`;
  if(cert.revokedAt)say('cert-msg',`${when(cert.revokedAt)}에 공증한 사람이 철회했어요.`);
  const label=labelOf(cert.dataHash);if(label&&!cert.revokedAt)say('cert-msg',`이 브라우저에 기억된 파일 이름: ${label}`);
  $('cert-revoke').hidden=!(cert.valid&&same(cert.attester,savedAddress()));
}
async function verifyFile(f){
  say('verify-msg','지문을 계산하는 중…');$('verify-msg').className='muted';
  try{const hash=await fingerprint(f),ok=same(hash,cert?.dataHash);
    $('verify-msg').className=ok?'result-ok':'result-bad';
    say('verify-msg',ok?`✔ 일치해요. "${f.name}"은(는) ${when(cert.time)}에 공증된 그 파일이에요.`:`✖ 다른 파일이에요. "${f.name}"의 지문이 증명서와 달라요. 1바이트만 달라도 지문이 바뀌어요.`);}
  catch(e){say('verify-msg',e.message);}
}
async function revoke(){
  if(!cert||!confirm('이 공증을 철회할까요? 기록은 남고 "철회됨"으로 표시되며 되돌릴 수 없어요.'))return;
  try{const {tx}=await api(`/api/proof/tx?action=revoke&value=${cert.uid}`);say('cert-msg','철회 거래를 서명하는 중…');
    await signAndSend(tx,'cert-msg');say('cert-msg','철회했어요.');setTimeout(()=>location.reload(),1500);}
  catch(e){say('cert-msg',e.message);}
}

// ---------- 내 기록 ----------
async function loadMine(){
  const box=$('mine'),address=savedAddress();
  if(!enabled||!address)return;
  box.replaceChildren(el('p',{className:'muted'},'불러오는 중…'));
  try{const r=await api(`/api/proof/attester/${address}`);
    if(!r.items.length){box.replaceChildren(el('p',{className:'muted'},'아직 공증한 파일이 없어요.'));return;}
    box.replaceChildren(el('ul',{className:'proof-list'},...r.items.slice().reverse().map(it=>el('li',{},
      el('b',{},labelOf(it.dataHash)||'(이름 모름)'),` · ${when(it.time)} · ${stateText(it)} · `,el('a',{href:`/proof/${it.uid}`},'증명서')))),
      ...(r.total>r.items.length?[el('p',{className:'muted'},`최근 ${r.items.length}건만 보여요. (전체 ${r.total}건)`)]:[]));
  }catch(e){box.replaceChildren(el('p',{className:'muted'},e.message));}
}

async function init(){
  bindDrop($('drop'),$('file'),$('pick'),chooseFile);
  bindDrop($('verify-drop'),$('verify-file'),$('verify-pick'),verifyFile);
  $('notarize').onclick=notarize;$('free-notarize').onclick=freeNotarize;
  fetch('/api/proof/free').then(r=>r.json()).then(d=>{freeReady=Boolean(d.ready);updateButton();}).catch(()=>{});$('refresh').onclick=loadMine;$('cert-revoke').onclick=revoke;
  $('cert-copy').onclick=()=>navigator.clipboard?.writeText(location.href).then(()=>say('cert-msg','링크를 복사했어요.'),()=>say('cert-msg',location.href));
  renderWallet();
  try{enabled=(await api('/api/proof/status')).enabled;}catch{enabled=false;}
  if(!enabled){$('disabled').hidden=false;return;}
  await Promise.all([loadCert(),loadMine()]);
}
init();
