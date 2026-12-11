// IEUM 웹 지갑: 키 생성·암호화·서명은 모두 브라우저에서 한다. 서버에는 주소만 보낸다.
// 대표 계정은 복구 문구에서 유도한 ieum1(ML-DSA-44)이다. 체인 v10부터 0x 서명은 ieum1으로 옮기는 송금과 계약 호출만 받는다.
const {ethers,IeumPQ:PQ}=window;
const STORE='ieum.webwallet.v1',IDLE_MS=5*60_000,CHAIN_ID=21004;
const $=id=>document.getElementById(id);
const say=(id,t)=>{$(id).textContent=t;};
const VIEWS=['v-start','v-phrase','v-quiz','v-import','v-password','v-locked','v-main'];
const show=id=>{for(const v of VIEWS)$(v).hidden=v!==id;};
const store={
  get(){try{return JSON.parse(localStorage.getItem(STORE)||'null');}catch{return null;}},
  set(v){localStorage.setItem(STORE,JSON.stringify(v));},
  clear(){try{localStorage.removeItem(STORE);}catch{}},
};
let cfg={limits:{}},captchaToken='',pending=null,wallet=null,pq=null,idle=null,failures=0,lockedUntil=0,draft=null;
let bal={own:0n,alias:0n,legacy:0n};
const GWEI=1_000_000_000n;
// ethers getBalance는 ieum1을 ENS 이름으로 보고 막으므로 RPC를 직접 부른다.
const getBal=async a=>BigInt(await provider.send('eth_getBalance',[a,'latest']));
const provider=new ethers.JsonRpcProvider(`${location.origin}/rpc`,CHAIN_ID,{staticNetwork:true});

async function api(path,body){
  const r=await fetch(path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);return data;
}

let captchaLoaded=false;
function loadCaptcha(){
  if(!cfg.turnstileSiteKey||captchaLoaded)return;captchaLoaded=true;
  const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;
  s.onload=()=>window.turnstile.render('#captcha',{sitekey:cfg.turnstileSiteKey,callback:t=>{captchaToken=t;},'expired-callback':()=>{captchaToken='';}});
  document.head.append(s);
}
const resetCaptcha=()=>{captchaToken='';try{window.turnstile?.reset();}catch{}};

// 서버에 ieum1 주소를 등록한다(짝인 0x도 함께). IP당 하루 한도를 넘으면 여기서 막힌다.
async function register(w){
  if(cfg.turnstileSiteKey&&!captchaToken)throw new Error('보안 확인을 먼저 해 주세요.');
  try{return await api('/api/wallet/register',{address:PQ.pqAccountFromMnemonic(w.mnemonic.phrase).address,legacy:w.address,captchaToken});}finally{resetCaptcha();}
}

// 새 지갑
async function startCreate(){
  say('start-msg','만드는 중…');
  try{const w=ethers.Wallet.createRandom();await register(w);pending=w;}
  catch(e){return say('start-msg',e.message);}
  say('start-msg','');const box=$('words');box.replaceChildren();
  for(const word of pending.mnemonic.phrase.split(' ')){const li=document.createElement('li');li.textContent=word;box.append(li);}
  $('wrote').checked=false;$('go-quiz').disabled=true;show('v-phrase');
}
function startQuiz(){
  const n=pending.mnemonic.phrase.split(' ').length,picks=new Set();
  while(picks.size<3)picks.add(1+crypto.getRandomValues(new Uint32Array(1))[0]%n);
  const box=$('quiz');box.replaceChildren();
  for(const i of [...picks].sort((a,b)=>a-b)){const l=document.createElement('label');l.textContent=`${i}번째 단어`;const inp=document.createElement('input');inp.dataset.i=i;inp.autocomplete='off';inp.spellcheck=false;l.append(inp);box.append(l);}
  $('words').replaceChildren();say('quiz-msg','');show('v-quiz');
}
function checkQuiz(){
  const words=pending.mnemonic.phrase.split(' ');
  const ok=[...$('quiz').querySelectorAll('input')].every(i=>i.value.trim().toLowerCase()===words[Number(i.dataset.i)-1]);
  if(!ok)return say('quiz-msg','맞지 않는 단어가 있어요. 적어 둔 종이를 다시 확인해 주세요.');
  show('v-password');
}

// 가져오기
async function doImport(){
  const phrase=$('phrase').value.trim().toLowerCase().split(/\s+/).join(' ');
  let w;try{w=ethers.Wallet.fromPhrase(phrase);}catch{return say('import-msg','복구 문구가 올바르지 않아요. 단어와 순서를 확인해 주세요.');}
  say('import-msg','확인 중…');
  try{await register(w);}catch(e){return say('import-msg',e.message);}
  $('phrase').value='';pending=w;show('v-password');
}

// 암호화 저장
async function savePassword(){
  const a=$('pw1').value,b=$('pw2').value;
  if(a.length<10)return say('pw-msg','10자 이상으로 정해 주세요.');
  if(a!==b)return say('pw-msg','두 비밀번호가 달라요.');
  $('pw-ok').disabled=true;
  try{
    const json=await pending.encrypt(a,p=>say('pw-msg',`암호화 중… ${Math.round(p*100)}%`));
    store.set({address:pending.address,keystore:json,createdAt:new Date().toISOString()});
    $('pw1').value='';$('pw2').value='';openWallet(pending);pending=null;
  }catch(e){say('pw-msg',e.message);}finally{$('pw-ok').disabled=false;}
}

// 잠금·열기
function lock(){
  wallet=null;pq=null;draft=null;clearTimeout(idle);$('secret-words').replaceChildren();$('secret-words').hidden=true;
  const saved=store.get();if(!saved){show('v-start');return loadCaptcha();}
  say('locked-addr',short(saved.pqAddress||saved.address));say('unlock-msg','');$('unlock-pw').value='';show('v-locked');
}
async function unlock(){
  if(Date.now()<lockedUntil)return say('unlock-msg',`잠시 후 다시 시도해 주세요. (${Math.ceil((lockedUntil-Date.now())/1000)}초)`);
  const saved=store.get();if(!saved)return show('v-start');
  $('unlock').disabled=true;
  try{const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,$('unlock-pw').value,p=>say('unlock-msg',`여는 중… ${Math.round(p*100)}%`));failures=0;$('unlock-pw').value='';openWallet(w);}
  catch{failures++;if(failures>=5){lockedUntil=Date.now()+30_000*2**Math.min(4,failures-5);}say('unlock-msg','비밀번호가 맞지 않아요.');}
  finally{$('unlock').disabled=false;}
}
function touch(){if(!wallet)return;clearTimeout(idle);idle=setTimeout(lock,IDLE_MS);}

const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'';
const fmt=wei=>Number(ethers.formatEther(wei)).toLocaleString('ko-KR',{maximumFractionDigits:6});

async function openWallet(w){
  wallet=w;pq=w.mnemonic?PQ.pqAccountFromMnemonic(w.mnemonic.phrase):null;show('v-main');touch();
  if(!pq){say('my-addr',w.address);say('my-name','복구 문구가 없는 지갑');say('balance','-');say('send-msg','이 지갑은 복구 문구가 없어 ieum1 주소를 만들 수 없어요. 복구 문구로 다시 가져와 주세요.');return;}
  const saved=store.get();if(saved&&saved.pqAddress!==pq.address)store.set({...saved,pqAddress:pq.address});
  say('my-addr',pq.address);say('my-name','내 지갑');say('legacy-addr',w.address);
  try{localStorage.setItem('ieum.learn.address',pq.address);}catch{}
  // 예전(0x) 웹 지갑 사용자는 ieum1 주소를 새로 등록한다. 이미 등록된 0x와 짝이면 하루 한도를 쓰지 않는다.
  api('/api/wallet/register',{address:pq.address,legacy:w.address}).catch(()=>{});
  refresh();loadMine();
  api(`/api/names/reverse?address=${alias()}`).then(d=>{if(d.name)say('my-name',d.name);}).catch(()=>{});
}
const alias=()=>PQ.pqEvmAlias(pq.address);
async function refresh(){
  if(!pq)return;say('balance','…');
  try{
    const [own,al,legacy]=await Promise.all([pq.address,alias(),wallet.address].map(a=>getBal(a)));
    bal={own,alias:al,legacy};say('balance',fmt(own+al));
    $('move-card').hidden=!(legacy>0n||al>0n);
    $('legacy-row').hidden=!(legacy>0n);say('legacy-amount',fmt(legacy));
    $('alias-row').hidden=!(al>0n);say('alias-amount',fmt(al));
    const empty=own+al+legacy===0n,f=cfg.faucet||{};$('faucet-card').hidden=!(f.enabled&&empty);
    if(f.enabled&&empty){say('faucet-amount',f.amount);loadCaptcha();}
  }catch{say('balance','확인 불가');}
}
const feeQuote=address=>provider.send('ieum_feeQuote',[{address}]).catch(()=>({}));
const pendingNonce=async a=>Number(BigInt(await provider.send('eth_getTransactionCount',[a,'pending'])));
// 서명한 IEUM 네이티브 거래를 보내고 블록에 담길 때까지 기다린다.
async function sendNative(signed,msgId){
  const hash=await provider.send('ieum_sendSignedTransaction',[JSON.parse(signed.raw)])||signed.expectedHash;
  return waitTx(hash,msgId);
}
async function waitTx(hash,msgId){
  say(msgId,`보냈어요. 블록에 담기길 기다리는 중… ${short(hash)}`);
  let receipt=null;for(let i=0;i<45&&!receipt;i++){await new Promise(r=>setTimeout(r,2000));receipt=await provider.send('eth_getTransactionReceipt',[hash]).catch(()=>null);}
  const msg=$(msgId);msg.textContent=!receipt?'아직 처리 중이에요. ':receipt.status==='0x1'?'완료됐어요. ':'실패했어요. ';
  const a=document.createElement('a');a.href=`/tx/${hash}`;a.textContent='거래 보기';msg.append(a);
  return receipt?.status==='0x1';
}
// ieum1 계정의 계약 호출(PqEvm). 가스는 계약용 0x 주소(별칭)로 추정하고, 바이트 요금만큼 가스를 더 잡는다.
async function sendPqEvm(tx,msgId,{gasLimit}={}){
  const value=BigInt(tx.value||0),data=tx.data||'0x',from=alias();
  const q=await feeQuote(pq.address),rate=BigInt(q.baseFeePerByte||GWEI),gasPrice=rate>GWEI?rate:GWEI;
  const gas=gasLimit?BigInt(gasLimit):BigInt(await provider.send('eth_estimateGas',[{from,to:tx.to,data,value:ethers.toQuantity(value)}]))*12n/10n;
  const byteFee=PQ.quoteFee(q,PQ.ML_DSA44_SIGNATURE_HEX,BigInt(data.replace(/^0x/,'').length)),limit=gas+(byteFee+gasPrice-1n)/gasPrice;
  const [own,al]=await Promise.all([getBal(pq.address),getBal(from)]);
  if(own+al<value+limit*gasPrice)throw new Error(`잔액이 부족해요. (보유 ${fmt(own+al)} IEUM)`);
  return sendNative(PQ.signPqEvm(pq,{to:tx.to,value,nonce:await pendingNonce(pq.address),data,gasLimit:limit,gasPrice}),msgId);
}

// 예전 0x 주소의 잔액을 ieum1으로 옮긴다(v10 이후에도 허용되는 0x 송금). 계약용 주소 잔액은 빈 계약 호출 한 번이면 합쳐진다.
async function moveLegacy(){
  touch();$('move-legacy').disabled=true;say('move-msg','옮기는 중…');
  try{
    const from=wallet.address.toLowerCase(),[balance,q,nonce]=await Promise.all([getBal(from),feeQuote(from),pendingNonce(from)]);
    const fee=PQ.quoteFee(q,PQ.LEGACY_SIGNATURE_HEX);
    if(balance<=fee)throw new Error('옮길 금액이 수수료보다 작아요.');
    await sendNative(PQ.signLegacyToPq(wallet.privateKey,{from,to:pq.address,value:balance-fee,nonce,fee}),'move-msg');refresh();
  }catch(e){say('move-msg',e.shortMessage||e.message);}
  finally{$('move-legacy').disabled=false;}
}
async function mergeAlias(){
  touch();$('merge-alias').disabled=true;say('move-msg','합치는 중…');
  try{await sendPqEvm({to:alias(),data:'0x'},'move-msg',{gasLimit:21_000n});refresh();}
  catch(e){say('move-msg',e.shortMessage||e.message);}
  finally{$('merge-alias').disabled=false;}
}

// 보내기: 먼저 받는 사람·금액·수수료를 보여 주고, 한 번 더 눌러야 서명한다.
async function resolveTo(input){
  const v=input.trim();
  if(PQ.isPqAddress(v.toLowerCase()))return {label:short(v.toLowerCase()),address:v.toLowerCase()};
  if(/^0x[0-9a-fA-F]{40}$/.test(v))return {label:short(v),address:v.toLowerCase()};
  const d=await api(`/api/names/lookup?name=${encodeURIComponent(v)}`);
  if(!d.enabled)throw new Error('이름 서비스가 아직 준비되지 않았어요. 주소로 보내 주세요.');
  if(!d.active||!d.address)throw new Error(`${d.fullName||v}은(는) 연결된 주소가 없어요.`);
  return {label:d.fullName,address:d.address.toLowerCase()};
}
async function preview(){
  touch();$('confirm').hidden=true;draft=null;if(!pq)return;
  let value;try{value=ethers.parseEther(String($('amount').value||'0'));}catch{return say('send-msg','금액을 확인해 주세요.');}
  if(value<=0n)return say('send-msg','0보다 큰 금액을 넣어 주세요.');
  say('send-msg','확인 중…');
  try{
    const to=await resolveTo($('to').value);
    if([pq.address,alias().toLowerCase()].includes(to.address))throw new Error('내 주소로는 보낼 수 없어요.');
    const [q,own]=await Promise.all([feeQuote(pq.address),getBal(pq.address)]);
    const fee=PQ.quoteFee(q,PQ.ML_DSA44_SIGNATURE_HEX);
    if(own<value+fee)throw new Error(bal.alias>0n?'아래 "옮길 잔액"에서 계약용 주소 잔액을 먼저 합쳐 주세요.':`잔액이 부족해요. (보유 ${fmt(own)} IEUM)`);
    draft={to:to.address,value,fee};
    say('c-to',to.label);say('c-addr',to.address);say('c-amount',fmt(value));say('c-fee',ethers.formatEther(fee));
    $('confirm').hidden=false;say('send-msg','');
  }catch(e){say('send-msg',e.shortMessage||e.message);}
}
// 예전 0x 주소로 하는 계약 호출(이름 옮기기 전용). 체인 v12 전까지만 받는다.
async function signAndSend(tx,msgId){
  const req={from:wallet.address,to:tx.to,data:tx.data||'0x',value:BigInt(tx.value||0)};
  const [estimated,nonce]=await Promise.all([provider.estimateGas(req),provider.getTransactionCount(wallet.address,'pending')]);
  const hash=await provider.send('eth_sendRawTransaction',[await wallet.signTransaction({to:req.to,data:req.data,value:req.value,gasLimit:BigInt(estimated)*12n/10n,gasPrice:1n,nonce,type:0,chainId:CHAIN_ID})]);
  return waitTx(hash,msgId);
}
async function send(){
  touch();if(!draft||!pq)return;
  const tx=draft;draft=null;$('confirm').hidden=true;$('preview').disabled=true;say('send-msg','서명해서 보내는 중…');
  try{
    const signed=PQ.signPqPayout(pq,{to:tx.to,value:tx.value,nonce:await pendingNonce(pq.address),fee:tx.fee});
    if(await sendNative(signed,'send-msg')){$('to').value='';$('amount').value='';}refresh();
  }catch(e){say('send-msg',e.shortMessage||e.message);}
  finally{$('preview').disabled=false;}
}

// 첫 IEUM 받기
async function claimFaucet(){
  touch();if(cfg.turnstileSiteKey&&!captchaToken)return say('faucet-msg','위쪽 보안 확인을 먼저 해 주세요.');
  $('faucet').disabled=true;say('faucet-msg','보내는 중…');
  try{
    const d=await api('/api/wallet/faucet',{address:pq.address,legacy:wallet.address,captchaToken});
    say('faucet-msg',`${d.amount} IEUM을 보냈어요. 블록에 담기면 잔액에 보여요.`);
    for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,3000));if(!wallet)return;const b=await getBal(pq.address).catch(()=>0n);if(b>0n){$('faucet-card').hidden=true;return refresh();}}
  }catch(e){say('faucet-msg',e.message);$('faucet').disabled=/오늘|이미|한 번/.test(e.message);} // 한도에 걸리면 다시 눌러도 소용없으니 버튼을 잠가 둔다
  finally{resetCaptcha();}
}

// 이름 사기
let nameDraft=null;
async function checkName(){
  touch();$('n-confirm').hidden=true;nameDraft=null;
  const name=$('n-name').value.trim().toLowerCase().replace(/\.ieum$/,''),years=Number($('n-years').value);
  say('n-msg','확인 중…');
  try{
    const d=await api(`/api/names/lookup?name=${encodeURIComponent(name)}`);
    if(!d.enabled)return say('n-msg','이름 서비스가 아직 준비되지 않았어요.');
    if(!d.valid)return say('n-msg','3~32자 소문자·숫자·하이픈만 쓸 수 있어요. 하이픈으로 시작하거나 끝날 수 없어요.');
    if(!d.available)return say('n-msg',`${d.fullName}은(는) 이미 주인이 있거나 예약된 이름이에요.`);
    nameDraft={name:d.name,years};say('n-full',d.fullName);say('n-term',`${years}년`);
    say('n-price',ethers.formatEther(BigInt(d.yearlyPriceWei)*BigInt(years)));$('n-confirm').hidden=false;say('n-msg','');
  }catch(e){say('n-msg',e.message);}
}
async function buyName(){
  touch();if(!nameDraft||!pq)return;const {name,years}=nameDraft;nameDraft=null;$('n-confirm').hidden=true;$('n-buy').disabled=true;
  say('n-msg','서명해서 보내는 중…');
  try{
    const d=await api(`/api/names/tx?action=register&name=${encodeURIComponent(name)}&owner=${alias()}&years=${years}`);
    if(await sendPqEvm(d.tx,'n-msg')){$('n-name').value='';loadMine();}
    refresh();
  }catch(e){say('n-msg',e.shortMessage||e.message);}
  finally{$('n-buy').disabled=false;}
}
async function setPrimary(name){
  touch();say('n-msg','대표 이름으로 정하는 중…');
  try{const d=await api(`/api/names/tx?action=setPrimary&name=${encodeURIComponent(name)}`);if(await sendPqEvm(d.tx,'n-msg')){say('my-name',`${name}.ieum`);loadMine(`${name}.ieum`);}}
  catch(e){say('n-msg',e.shortMessage||e.message);}
}
// 서버 조회는 15초 캐시라 방금 바꾼 대표 이름은 primary로 직접 넘긴다.
async function loadMine(primary){
  if(!pq)return;const box=$('n-mine'),me=alias();
  try{
    const [owned,legacy,rev]=await Promise.all([api(`/api/names/owned?address=${me}`),api(`/api/names/owned?address=${wallet.address}`),api(`/api/names/reverse?address=${me}`)]);
    box.replaceChildren();if(!owned.enabled)return;
    const list=[...(owned.names||[]).map(n=>({...n,old:false})),...(legacy.names||[]).map(n=>({...n,old:true}))];if(!list.length)return;
    const h=document.createElement('h3');h.textContent='내 이름';box.append(h);
    for(const n of list){
      const row=document.createElement('div');row.className='name-item';
      const t=document.createElement('b');t.textContent=n.fullName;row.append(t);
      const exp=n.expiresAt?new Date(Number(n.expiresAt)>1e12?Number(n.expiresAt):Number.isFinite(Number(n.expiresAt))?Number(n.expiresAt)*1000:n.expiresAt):null;
      if(exp&&!Number.isNaN(exp.getTime())){const s=document.createElement('span');s.className='muted';s.textContent=` · ${exp.toLocaleDateString('ko-KR')}까지`;row.append(s);}
      if(n.old){const b=document.createElement('button');b.type='button';b.className='ghost small';b.textContent='새 주소로 옮기기';b.onclick=()=>moveName(n.name);row.append(' ',b);}
      else if((primary||rev.name)===n.fullName){const b=document.createElement('span');b.className='badge';b.textContent='대표';row.append(b);}
      else{const b=document.createElement('button');b.type='button';b.className='ghost small';b.textContent='대표 이름으로';b.onclick=()=>setPrimary(n.name);row.append(' ',b);}
      box.append(row);
    }
  }catch{box.replaceChildren();}
}
// 예전 0x 주소가 가진 이름을 ieum1의 계약용 주소로 보낸다. 0x 계약 호출은 체인 v12 전까지만 된다.
async function moveName(name){
  touch();say('n-msg','새 주소로 옮기는 중…');
  try{const d=await api(`/api/names/tx?action=transfer&name=${encodeURIComponent(name)}&from=${wallet.address}&to=${alias()}`);if(await signAndSend(d.tx,'n-msg'))loadMine();}
  catch(e){say('n-msg',e.shortMessage||e.message);}
}

// 보안 메뉴
let secretMode='';
function askSecret(mode){touch();secretMode=mode;$('secret').hidden=false;$('secret-pw').value='';say('sec-msg',mode==='phrase'?'비밀번호를 다시 넣으면 60초 동안 보여 줘요.':'비밀번호를 다시 넣어 주세요.');}
async function secretOk(){
  const saved=store.get();if(!saved)return;
  try{
    const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,$('secret-pw').value,p=>say('sec-msg',`확인 중… ${Math.round(p*100)}%`));
    $('secret').hidden=true;$('secret-pw').value='';
    if(secretMode==='phrase'){
      if(!w.mnemonic)return say('sec-msg','이 지갑에는 저장된 복구 문구가 없어요.');
      const box=$('secret-words');box.replaceChildren();for(const word of w.mnemonic.phrase.split(' ')){const li=document.createElement('li');li.textContent=word;box.append(li);}
      box.hidden=false;say('sec-msg','주변에 보는 사람이 없는지 확인하세요.');
      setTimeout(()=>{box.replaceChildren();box.hidden=true;say('sec-msg','');},60_000);
    }else if(secretMode==='remove'){
      store.clear();say('sec-msg','');lock();
    }
  }catch{say('sec-msg','비밀번호가 맞지 않아요.');}
}
function exportKeystore(){
  touch();const saved=store.get();if(!saved)return;
  const blob=new Blob([saved.keystore],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=`ieum-wallet-${saved.address.slice(2,10).toLowerCase()}.json`;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  say('sec-msg','비밀번호로 암호화된 파일이에요. 비밀번호와 따로 보관하세요.');
}

// 연결
$('go-create').onclick=startCreate;$('go-import').onclick=()=>{say('import-msg','');show('v-import');};
$('wrote').onchange=()=>{$('go-quiz').disabled=!$('wrote').checked;};
$('go-quiz').onclick=startQuiz;$('quiz-ok').onclick=checkQuiz;
$('quiz-back').onclick=()=>{const box=$('words');box.replaceChildren();for(const word of pending.mnemonic.phrase.split(' ')){const li=document.createElement('li');li.textContent=word;box.append(li);}show('v-phrase');};
$('import-back').onclick=()=>show('v-start');$('import-ok').onclick=doImport;
$('pw-ok').onclick=savePassword;$('unlock').onclick=unlock;
$('unlock-pw').addEventListener('keydown',e=>{if(e.key==='Enter')unlock();});
$('forgot').onclick=()=>{if(confirm('이 브라우저에 저장된 지갑을 지우고 복구 문구로 다시 가져올까요? 복구 문구가 없으면 IEUM을 되찾을 수 없어요.')){store.clear();show('v-import');loadCaptcha();}};
$('lock').onclick=lock;$('reload').onclick=()=>{touch();refresh();};
$('copy').onclick=async()=>{touch();try{await navigator.clipboard.writeText(pq?.address||wallet.address);say('send-msg','주소를 복사했어요.');}catch{say('send-msg','복사하지 못했어요. 직접 선택해 주세요.');}};
$('preview').onclick=preview;$('c-cancel').onclick=()=>{draft=null;$('confirm').hidden=true;};$('c-send').onclick=send;
$('faucet').onclick=claimFaucet;$('move-legacy').onclick=moveLegacy;$('merge-alias').onclick=mergeAlias;$('n-check').onclick=checkName;$('n-buy').onclick=buyName;$('n-cancel').onclick=()=>{nameDraft=null;$('n-confirm').hidden=true;};
$('n-name').addEventListener('keydown',e=>{if(e.key==='Enter')checkName();});
$('show-phrase').onclick=()=>askSecret('phrase');$('remove').onclick=()=>askSecret('remove');$('export').onclick=exportKeystore;$('secret-ok').onclick=secretOk;
for(const ev of ['click','keydown'])document.addEventListener(ev,touch);
window.addEventListener('pagehide',()=>{wallet=null;pq=null;pending=null;});

(async()=>{
  try{cfg=await api('/api/wallet/config');}catch{}
  const l=cfg.limits||{};if(l.walletCreatePerDay!=null)say('limits',`(지갑 ${l.walletCreatePerDay}개, 거래 ${l.sendPerDay}건)`);
  if(store.get())lock();else{show('v-start');loadCaptcha();}
})();
