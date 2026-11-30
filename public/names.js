const $=id=>document.getElementById(id),CHAIN_HEX='0x520c',eth=window.ethereum;
let account='',current=null,info=null;
const api=async path=>{const res=await fetch(path,{credentials:'same-origin'});const body=await res.json().catch(()=>({}));if(!res.ok)throw new Error(body.error||'요청에 실패했어요.');return body;};
const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'-';
const day=iso=>iso?new Date(iso).toLocaleDateString('ko-KR'):'-';
const say=(id,text)=>{$(id).textContent=text;};
const el=(tag,props={},...kids)=>{const node=Object.assign(document.createElement(tag),props);node.append(...kids);return node;};
const same=(a,b)=>a&&b&&a.toLowerCase()===b.toLowerCase();

async function ensureChain(){
  const chainId=await eth.request({method:'eth_chainId'});if(chainId.toLowerCase()===CHAIN_HEX)return;
  try{await eth.request({method:'wallet_switchEthereumChain',params:[{chainId:CHAIN_HEX}]});}
  catch(error){if(error?.code===4902){await addNetwork();return;}throw error;}
}
async function addNetwork(){
  if(!eth)return say('wallet-msg','브라우저 지갑(MetaMask 등)을 먼저 설치해 주세요.');
  await eth.request({method:'wallet_addEthereumChain',params:[{chainId:CHAIN_HEX,chainName:'IEUM Chain',nativeCurrency:{name:'IEUM',symbol:'IEUM',decimals:18},rpcUrls:[`${location.origin}/rpc`],blockExplorerUrls:[location.origin]}]});
  say('wallet-msg','이음체인 네트워크를 추가했어요.');
}
async function connect(){
  if(!eth)return say('wallet-msg','브라우저 지갑(MetaMask 등)이 없어요. 설치 후 다시 시도해 주세요.');
  try{[account]=await eth.request({method:'eth_requestAccounts'});await ensureChain();say('who',short(account));$('who').title=account;say('wallet-msg','연결됐어요.');await loadMine();if(current)renderResult();}
  catch(error){say('wallet-msg',error?.message||'연결이 취소됐어요.');}
}
// 지갑으로 거래를 보내고 블록에 들어갈 때까지 기다립니다.
async function sendTx(query,label,msgId='message'){
  if(!account)await connect();if(!account)return false;
  try{await ensureChain();const body=await api(`/api/names/tx?${new URLSearchParams(query)}`);
    say(msgId,`지갑에서 ${label}${body.valueIeum!=='0'?` (${body.valueIeum} IEUM)`:''} 거래를 확인해 주세요…`);
    const hash=await eth.request({method:'eth_sendTransaction',params:[{from:account,...body.tx}]});
    say(msgId,`${label} 거래를 보냈어요. 블록에 들어가길 기다리는 중… ${short(hash)}`);
    for(let i=0;i<60;i++){const receipt=await eth.request({method:'eth_getTransactionReceipt',params:[hash]}).catch(()=>null);
      if(receipt){if(Number(receipt.status)!==1)throw new Error(`${label} 거래가 실패했어요.`);say(msgId,`${label} 완료!`);return true;}
      await new Promise(r=>setTimeout(r,2000));}
    say(msgId,`${label} 거래가 아직 확정되지 않았어요. 잠시 후 새로고침해 주세요.`);return true;
  }catch(error){say(msgId,error?.message||'거래가 취소됐어요.');return false;}
}

async function loadPrices(){
  const body=await api('/api/names/prices');if(body.enabled===false){$('disabled').hidden=false;$('prices').replaceChildren(el('tr',{},el('td',{colSpan:3,textContent:'준비 중'})));return;}
  const max=Math.max(...body.prices.map(p=>Number(p.yearlyPrice)));
  $('prices').replaceChildren(...body.prices.map(p=>{const bar=el('div',{className:'bar'});bar.style.width=`${Math.max(2,Number(p.yearlyPrice)/max*100)}%`;return el('tr',{},el('td',{textContent:p.length}),el('td',{textContent:`${p.yearlyPrice} IEUM`}),el('td',{},bar));}));
}

async function lookup(){
  const name=$('name').value.trim().toLowerCase().replace(/\.ieum$/,'');if(!name)return say('message','이름을 입력하세요.');
  say('message','검색 중…');
  try{info=await api(`/api/names/lookup?name=${encodeURIComponent(name)}`);
    if(info.enabled===false){$('disabled').hidden=false;return say('message','');}
    if(!info.valid){$('result').hidden=true;return say('message','3~32자 소문자·숫자·하이픈만 쓸 수 있고, 하이픈으로 시작하거나 끝날 수 없어요.');}
    current=info.name;history.replaceState(null,'',`?name=${encodeURIComponent(current)}`);renderResult();say('message','');
  }catch(error){say('message',error.message);}
}
function renderResult(){
  if(!info)return;$('result').hidden=false;say('full',info.fullName);
  say('state',info.available?'살 수 있어요':info.active?'사용 중':info.owner?'만료(유예기간)':'예약된 이름');
  say('owner',info.owner?(same(info.owner,account)?'나':short(info.owner)):'-');$('owner').title=info.owner||'';
  say('addr',short(info.address));$('addr').title=info.address||'';say('expires',day(info.expiresAt));
  $('buy').hidden=!info.available;updateTotal();
}
function updateTotal(){if(info?.yearlyPrice)say('total',(Number(info.yearlyPrice)*Number($('years').value)).toLocaleString('ko-KR',{maximumFractionDigits:6}));}
async function purchase(){
  if(!info?.available)return;
  const ok=await sendTx({action:'register',name:info.name,years:$('years').value,owner:account||''},`${info.fullName} 구매`);
  if(ok){await lookup();await loadMine();}
}

async function loadMine(){
  if(!account)return;$('mine').replaceChildren(el('p',{className:'muted',textContent:'불러오는 중…'}));
  try{const [owned,primary]=await Promise.all([api(`/api/names/owned?address=${account}`),api(`/api/names/reverse?address=${account}`)]);
    say('primary',primary.name?`대표 이름: ${primary.name}`:'대표 이름이 아직 없어요.');
    if(!owned.names?.length)return $('mine').replaceChildren(el('p',{className:'muted',textContent:'아직 가진 이름이 없어요.'}));
    $('mine').replaceChildren(...owned.names.map(item=>nameItem(item,primary.name)));
  }catch(error){$('mine').replaceChildren(el('p',{className:'muted',textContent:error.message}));}
}
function nameItem(item,primaryName){
  const msg=el('p',{className:'muted'}),id=`m-${item.name}`;msg.id=id;
  const left=item.expiresAt?Math.ceil((new Date(item.expiresAt)-Date.now())/86400000):0;
  const badge=el('span',{className:`badge${left<30?' warn':''}`,textContent:left>0?`${left}일 남음`:'만료됨'});
  const isPrimary=primaryName===item.fullName,linked=same(item.address,account);
  const target=el('input',{placeholder:'받을 주소 0x…',autocomplete:'off'});
  const btn=(text,fn,cls='ghost')=>el('button',{type:'button',className:cls,textContent:text,onclick:fn});
  const done=async ok=>{if(ok){await loadMine();if(current===item.name)await lookup();}};
  return el('div',{className:'name-item'},
    el('h3',{},item.fullName,badge,isPrimary?el('span',{className:'badge',textContent:'대표'}):''),
    el('p',{className:'muted',textContent:`연결 주소 ${short(item.address)} · 만료 ${day(item.expiresAt)} · 1년 ${item.yearlyPrice} IEUM`}),
    el('div',{className:'row'},
      btn('1년 갱신',async()=>done(await sendTx({action:'renew',name:item.name,years:1},'1년 갱신',id))),
      linked?'':btn('내 주소로 연결',async()=>done(await sendTx({action:'setAddr',name:item.name,addr:account},'주소 연결',id))),
      isPrimary||!linked?'':btn('대표 이름으로',async()=>done(await sendTx({action:'setPrimary',name:item.name},'대표 이름 지정',id)))),
    el('div',{className:'row'},target,btn('보내기',async()=>{const to=target.value.trim();if(!/^0x[0-9a-fA-F]{40}$/.test(to))return say(id,'받을 주소를 정확히 입력하세요.');
      if(!confirm(`${item.fullName}을(를) ${to} 로 보낼까요? 되돌릴 수 없어요.`))return;done(await sendTx({action:'transfer',name:item.name,from:account,to},'이름 보내기',id));})),
    msg);
}

$('connect').onclick=connect;$('network').onclick=()=>addNetwork().catch(e=>say('wallet-msg',e?.message||'취소됐어요.'));
$('lookup').onclick=lookup;$('name').onkeydown=e=>{if(e.key==='Enter')lookup();};
$('years').onchange=updateTotal;$('purchase').onclick=purchase;$('refresh').onclick=loadMine;
eth?.on?.('accountsChanged',list=>{account=list[0]||'';say('who',account?short(account):'연결 안 됨');loadMine();renderResult();});
loadPrices().catch(e=>say('message',e.message));
const initial=new URLSearchParams(location.search).get('name');if(initial){$('name').value=initial;lookup();}
eth?.request({method:'eth_accounts'}).then(list=>{if(list?.[0]){account=list[0];say('who',short(account));loadMine();}}).catch(()=>{});
