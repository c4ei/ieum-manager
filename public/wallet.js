// IEUM 웹 지갑: 키 생성·암호화·서명은 모두 브라우저에서 한다. 서버에는 주소만 보낸다.
const {ethers}=window;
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
let cfg={limits:{}},captchaToken='',pending=null,wallet=null,idle=null,failures=0,lockedUntil=0,draft=null;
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

// 서버에 주소를 등록한다. IP당 하루 한도를 넘으면 여기서 막힌다.
async function register(address){
  if(cfg.turnstileSiteKey&&!captchaToken)throw new Error('보안 확인을 먼저 해 주세요.');
  try{return await api('/api/wallet/register',{address,captchaToken});}finally{resetCaptcha();}
}

// 새 지갑
async function startCreate(){
  say('start-msg','만드는 중…');
  try{const w=ethers.Wallet.createRandom();await register(w.address);pending=w;}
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
  try{await register(w.address);}catch(e){return say('import-msg',e.message);}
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
  wallet=null;draft=null;clearTimeout(idle);$('secret-words').replaceChildren();$('secret-words').hidden=true;
  const saved=store.get();if(!saved){show('v-start');return loadCaptcha();}
  say('locked-addr',short(saved.address));say('unlock-msg','');$('unlock-pw').value='';show('v-locked');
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
  wallet=w;show('v-main');touch();
  say('my-addr',w.address);say('my-name','내 지갑');
  try{localStorage.setItem('ieum.learn.address',w.address);}catch{}
  refresh();loadMine();
  api(`/api/names/reverse?address=${w.address}`).then(d=>{if(d.name)say('my-name',d.name);}).catch(()=>{});
}
async function refresh(){
  if(!wallet)return;say('balance','…');
  try{
    const b=await provider.getBalance(wallet.address);say('balance',fmt(b));
    const f=cfg.faucet||{};$('faucet-card').hidden=!(f.enabled&&b===0n);
    if(f.enabled&&b===0n){say('faucet-amount',f.amount);loadCaptcha();}
  }catch{say('balance','확인 불가');}
}

// 보내기: 먼저 받는 사람·금액·수수료를 보여 주고, 한 번 더 눌러야 서명한다.
async function resolveTo(input){
  const v=input.trim();
  if(/^0x[0-9a-fA-F]{40}$/.test(v))return {label:short(v),address:ethers.getAddress(v)};
  const d=await api(`/api/names/lookup?name=${encodeURIComponent(v)}`);
  if(!d.enabled)throw new Error('이름 서비스가 아직 준비되지 않았어요. 주소로 보내 주세요.');
  if(!d.active||!d.address)throw new Error(`${d.fullName||v}은(는) 연결된 주소가 없어요.`);
  return {label:d.fullName,address:ethers.getAddress(d.address)};
}
async function preview(){
  touch();$('confirm').hidden=true;draft=null;
  let value;try{value=ethers.parseEther(String($('amount').value||'0'));}catch{return say('send-msg','금액을 확인해 주세요.');}
  if(value<=0n)return say('send-msg','0보다 큰 금액을 넣어 주세요.');
  say('send-msg','확인 중…');
  try{
    const to=await resolveTo($('to').value);
    if(to.address.toLowerCase()===wallet.address.toLowerCase())throw new Error('내 주소로는 보낼 수 없어요.');
    const [gasLimit,fee,balance]=await Promise.all([provider.estimateGas({from:wallet.address,to:to.address,value}),provider.send('eth_gasPrice',[]),provider.getBalance(wallet.address)]);
    const gasPrice=BigInt(fee||1),cost=gasLimit*gasPrice;
    if(balance<value+cost)throw new Error(`잔액이 부족해요. (보유 ${fmt(balance)} IEUM)`);
    draft={to:to.address,value,gasLimit,gasPrice,type:0,chainId:CHAIN_ID};
    say('c-to',to.label);say('c-addr',to.address);say('c-amount',fmt(value));say('c-fee',ethers.formatEther(cost));
    $('confirm').hidden=false;say('send-msg','');
  }catch(e){say('send-msg',e.shortMessage||e.message);}
}
// 서명·전송 공통: 이음체인 블록 형식에 기대지 않도록 직접 서명하고 원시 거래만 보낸다.
async function signAndSend(tx,msgId){
  const req={from:wallet.address,to:tx.to,data:tx.data||'0x',value:BigInt(tx.value||0)};
  const [estimated,price,balance,nonce]=await Promise.all([tx.gasLimit??provider.estimateGas(req),tx.gasPrice??provider.send('eth_gasPrice',[]),provider.getBalance(wallet.address),provider.getTransactionCount(wallet.address,'pending')]);
  const gasPrice=BigInt(price||1),gasLimit=req.data==='0x'?BigInt(estimated):BigInt(estimated)*12n/10n;
  if(balance<req.value+gasLimit*gasPrice)throw new Error(`잔액이 부족해요. (보유 ${fmt(balance)} IEUM)`);
  const hash=await provider.send('eth_sendRawTransaction',[await wallet.signTransaction({to:req.to,data:req.data,value:req.value,gasLimit,gasPrice,nonce,type:0,chainId:CHAIN_ID})]);
  say(msgId,`보냈어요. 블록에 담기길 기다리는 중… ${short(hash)}`);
  let receipt=null;for(let i=0;i<45&&!receipt;i++){await new Promise(r=>setTimeout(r,2000));receipt=await provider.send('eth_getTransactionReceipt',[hash]).catch(()=>null);}
  const msg=$(msgId);msg.textContent=!receipt?'아직 처리 중이에요. ':receipt.status==='0x1'?'완료됐어요. ':'실패했어요. ';
  const a=document.createElement('a');a.href=`/tx/${hash}`;a.textContent='거래 보기';msg.append(a);
  return receipt?.status==='0x1';
}
async function send(){
  touch();if(!draft||!wallet)return;
  const tx=draft;draft=null;$('confirm').hidden=true;$('preview').disabled=true;say('send-msg','서명해서 보내는 중…');
  try{if(await signAndSend(tx,'send-msg')){$('to').value='';$('amount').value='';}refresh();}
  catch(e){say('send-msg',e.shortMessage||e.message);}
  finally{$('preview').disabled=false;}
}

// 첫 IEUM 받기
async function claimFaucet(){
  touch();if(cfg.turnstileSiteKey&&!captchaToken)return say('faucet-msg','위쪽 보안 확인을 먼저 해 주세요.');
  $('faucet').disabled=true;say('faucet-msg','보내는 중…');
  try{
    const d=await api('/api/wallet/faucet',{address:wallet.address,captchaToken});
    say('faucet-msg',`${d.amount} IEUM을 보냈어요. 블록에 담기면 잔액에 보여요.`);
    for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,3000));if(!wallet)return;const b=await provider.getBalance(wallet.address).catch(()=>0n);if(b>0n){$('faucet-card').hidden=true;return refresh();}}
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
  touch();if(!nameDraft||!wallet)return;const {name,years}=nameDraft;nameDraft=null;$('n-confirm').hidden=true;$('n-buy').disabled=true;
  say('n-msg','서명해서 보내는 중…');
  try{
    const d=await api(`/api/names/tx?action=register&name=${encodeURIComponent(name)}&owner=${wallet.address}&years=${years}`);
    if(await signAndSend(d.tx,'n-msg')){$('n-name').value='';loadMine();}
    refresh();
  }catch(e){say('n-msg',e.shortMessage||e.message);}
  finally{$('n-buy').disabled=false;}
}
async function setPrimary(name){
  touch();say('n-msg','대표 이름으로 정하는 중…');
  try{const d=await api(`/api/names/tx?action=setPrimary&name=${encodeURIComponent(name)}`);if(await signAndSend(d.tx,'n-msg')){say('my-name',`${name}.ieum`);loadMine(`${name}.ieum`);}}
  catch(e){say('n-msg',e.shortMessage||e.message);}
}
// 서버 조회는 15초 캐시라 방금 바꾼 대표 이름은 primary로 직접 넘긴다.
async function loadMine(primary){
  if(!wallet)return;const box=$('n-mine');
  try{
    const [owned,rev]=await Promise.all([api(`/api/names/owned?address=${wallet.address}`),api(`/api/names/reverse?address=${wallet.address}`)]);
    box.replaceChildren();if(!owned.enabled||!owned.names?.length)return;
    const h=document.createElement('h3');h.textContent='내 이름';box.append(h);
    for(const n of owned.names){
      const row=document.createElement('div');row.className='name-item';
      const t=document.createElement('b');t.textContent=n.fullName;row.append(t);
      const exp=n.expiresAt?new Date(Number(n.expiresAt)>1e12?Number(n.expiresAt):Number.isFinite(Number(n.expiresAt))?Number(n.expiresAt)*1000:n.expiresAt):null;
      if(exp&&!Number.isNaN(exp.getTime())){const s=document.createElement('span');s.className='muted';s.textContent=` · ${exp.toLocaleDateString('ko-KR')}까지`;row.append(s);}
      if((primary||rev.name)===n.fullName){const b=document.createElement('span');b.className='badge';b.textContent='대표';row.append(b);}
      else{const b=document.createElement('button');b.type='button';b.className='ghost small';b.textContent='대표 이름으로';b.onclick=()=>setPrimary(n.name);row.append(' ',b);}
      box.append(row);
    }
  }catch{box.replaceChildren();}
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
$('copy').onclick=async()=>{touch();try{await navigator.clipboard.writeText(wallet.address);say('send-msg','주소를 복사했어요.');}catch{say('send-msg','복사하지 못했어요. 직접 선택해 주세요.');}};
$('preview').onclick=preview;$('c-cancel').onclick=()=>{draft=null;$('confirm').hidden=true;};$('c-send').onclick=send;
$('faucet').onclick=claimFaucet;$('n-check').onclick=checkName;$('n-buy').onclick=buyName;$('n-cancel').onclick=()=>{nameDraft=null;$('n-confirm').hidden=true;};
$('n-name').addEventListener('keydown',e=>{if(e.key==='Enter')checkName();});
$('show-phrase').onclick=()=>askSecret('phrase');$('remove').onclick=()=>askSecret('remove');$('export').onclick=exportKeystore;$('secret-ok').onclick=secretOk;
for(const ev of ['click','keydown'])document.addEventListener(ev,touch);
window.addEventListener('pagehide',()=>{wallet=null;pending=null;});

(async()=>{
  try{cfg=await api('/api/wallet/config');}catch{}
  const l=cfg.limits||{};if(l.walletCreatePerDay!=null)say('limits',`(지갑 ${l.walletCreatePerDay}개, 거래 ${l.sendPerDay}건)`);
  if(store.get())lock();else{show('v-start');loadCaptcha();}
})();
