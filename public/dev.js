// IEUM 개발 놀이터: 컴파일(워커)·서명은 브라우저에서, 체인 접근은 같은 출처 /rpc 로만 한다.
// 체인 v12부터 0x 계정의 EVM 거래는 막혀서, 배포·쓰기는 웹 지갑 복구 문구에서 만든 ieum1(ML-DSA) 계정의 PqEvm 거래로 보낸다.
// 파일 이름이 .ieum 이면 이음 스크립트(/vendor/ieum-script.js)로 Solidity를 만든 뒤 같은 워커로 컴파일한다.
const {ethers,IeumPQ:PQ}=window;
const GWEI=1_000_000_000n;
const CHAIN_ID=21004,WALLET_STORE='ieum.webwallet.v1',DEPLOY_STORE='ieum.dev.deployments.v1',DRAFT_STORE='ieum.dev.draft.v1',IDLE_MS=5*60_000;
const $=id=>document.getElementById(id);
const say=(id,t)=>{$(id).textContent=t;};
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null));return n;};
const short=a=>a?`${a.slice(0,6)}…${a.slice(-4)}`:'';
const nm=(names,n)=>names?.[n]||n; // 이음 스크립트 한글 이름(k_…)을 원래 이름으로
const fee=wei=>wei<10n**12n?`${wei.toLocaleString()} wei (0.000001 IEUM 미만)`:`약 ${ethers.formatEther(wei)} IEUM`;
const fmt=wei=>Number(ethers.formatEther(wei)).toLocaleString('ko-KR',{maximumFractionDigits:6});
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
// 같은 요청을 잠깐 캐시하는 ethers 기본값을 끈다(배포 직후 잔액·nonce가 옛값으로 보이는 문제 방지).
const provider=new ethers.JsonRpcProvider(`${location.origin}/rpc`,CHAIN_ID,{staticNetwork:true,cacheTimeout:-1});

const TEMPLATES=[
  {id:'IeumToken',title:'토큰 (ERC-20)',tag:'기본',desc:'이름·기호·초기 발행량으로 나만의 토큰을 만들어요. 소유자만 추가 발행.',args:'예: "Study Coin", "STC", 1000'},
  {id:'IeumBadge',title:'배지 (양도 불가 NFT)',tag:'신원·퀘스트',desc:'발급자가 주는 소울바운드 배지. 퀘스트 완료·자격 증명에 써요. 개인정보는 넣지 마세요.',args:'예: "IEUM Quest", "IQB"'},
  {id:'GameItems',title:'게임 아이템 (ERC-1155)',tag:'게임',desc:'아이템 종류·공급 한도를 만들고 게임 서버가 지급. 귀속템(거래 불가)도 지원해요.',args:'예: "https://game.example/items/{id}.json"'},
  {id:'Escrow',title:'에스크로',tag:'거래',desc:'구매자가 맡기고 받으면 풀어 줘요. 중재자 분쟁·기한 초과 환불 포함.',args:'인자 없음'},
  {id:'MatchEscrow',title:'게임 대전 판돈',tag:'게임',desc:'두 플레이어가 같은 판돈을 걸고, 게임 서버(심판) 서명으로 승자에게 지급해요.',args:'예: 심판 주소, 수수료 받을 주소, 수수료 bps(500=5%)'},
  {id:'ScriptPiggy',ext:'ieum',title:'한글 저금통',tag:'이음 스크립트',desc:'한글로만 쓴 계약. 누구나 IEUM을 넣고 주인만 꺼내요.',args:''},
  {id:'ScriptCoin',ext:'ieum',title:'쉬운 토큰',tag:'이음 스크립트',desc:'표·사건·보기로 직접 만드는 토큰. 처음 배우기 좋아요.',args:'예: 1000'},
  {id:'ScriptTemplates',ext:'ieum',title:'토큰·NFT 템플릿',tag:'이음 스크립트',desc:'use Token / use Nft 한 줄로 ERC-20·ERC-721을 만들어요.',args:''},
  {id:'ScriptEscrow',ext:'ieum',title:'쉬운 에스크로',tag:'이음 스크립트',desc:'구매자가 맡기고 확인하면 판매자에게 보내요.',args:'예: 판매자 주소, 1 IEUM'},
  {id:'',title:'빈 계약',tag:'직접',desc:'처음부터 직접 작성해요.',args:''},
];
const BLANK=`// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract Hello {
    string public message = unicode"안녕, IEUM!";
    event Changed(address indexed by, string message);

    function setMessage(string calldata next) external {
        message = next;
        emit Changed(msg.sender, next);
    }
}
`;

// ---------- 컴파일 ----------
let worker=null,workerReady=null,seq=0;const waiting=new Map();
function startWorker(){
  worker=new Worker('/dev-worker.js');
  workerReady=new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(new Error('컴파일러를 불러오지 못했어요. 새로고침해 주세요.')),60_000);
    worker.addEventListener('message',({data})=>{
      if(data?.ready){clearTimeout(t);resolve(data.version);return;}
      const w=waiting.get(data?.id);if(w){waiting.delete(data.id);data.ok?w.resolve(data.output):w.reject(new Error(data.error));}
    });
    worker.addEventListener('error',e=>{clearTimeout(t);reject(new Error(e.message||'컴파일러 오류'));});
  });
  workerReady.then(v=>say('compile-msg',`컴파일러 solc ${v} 준비됨`)).catch(e=>say('compile-msg',e.message));
}
function compileSources(sources){
  return workerReady.then(()=>new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});worker.postMessage({id,sources});}));
}

let compiled={},current=null,templateLoading=null;
async function compile(){
  if(templateLoading)await templateLoading; // 템플릿을 고른 직후 누르면 옛 코드를 컴파일하던 문제
  const file=($('file').value.trim()||'MyContract.sol').replace(/[^\w.-]/g,'_');
  const code=$('code').value;save(DRAFT_STORE,{file,code});
  $('compile').disabled=true;say('compile-msg','컴파일 중…');$('diag').replaceChildren();$('gen').hidden=true;
  try{
    let sources={[file]:{content:code}},script=null;
    if(file.endsWith('.ieum')){
      const IS=await import('/vendor/ieum-script.js?v=10073');
      script=IS.toSolidity(code,{file});
      if(!script.ok){
        for(const e of script.errors)$('diag').append(el('li',{className:'err'},el('b',{},`${e.line}줄 ${e.col}칸 `),e.message));
        say('compile-msg',`이음 스크립트 오류 ${script.errors.length}개`);$('s-result').hidden=true;$('s-deploy').hidden=true;return;
      }
      sources={'Main.sol':{content:script.solidity}};$('gen-code').textContent=script.solidity;$('gen').hidden=false;
    }
    const out=await compileSources(sources);
    const errors=(out.errors||[]).sort((a,b)=>(a.severity==='error'?0:1)-(b.severity==='error'?0:1));
    for(const e of errors){
      const src=script&&e.sourceLocation?script.lineMap[script.solidity.slice(0,e.sourceLocation.start).split('\n').length-1]:0;
      const li=el('li',{className:e.severity==='error'?'err':'warn'},el('b',{},e.severity==='error'?'오류 ':'경고 '),src?el('b',{},`(원본 ${src}줄) `):null,el('pre',{},e.formattedMessage||e.message));
      if(/import/i.test(e.message||'')&&/not supported|not found/i.test(e.message||''))li.append(el('p',{className:'muted'},'놀이터는 한 파일만 컴파일해요. 외부 import(OpenZeppelin 등)는 스타터 킷(Hardhat·Foundry)에서 써 주세요.'));
      $('diag').append(li);
    }
    if(errors.some(e=>e.severity==='error')){say('compile-msg','컴파일 실패');$('s-result').hidden=true;$('s-deploy').hidden=true;return;}
    compiled={};
    for(const [,cs] of Object.entries(out.contracts||{}))for(const [name,c] of Object.entries(cs)){
      if(!c.evm?.bytecode?.object)continue; // 인터페이스·추상 계약은 배포 대상이 아님
      const mine=script?.contracts.find(x=>x.solName===name);
      if(script&&!mine)continue; // 이음 스크립트가 넣은 바탕 계약
      compiled[mine?mine.name:name]={abi:c.abi,bytecode:`0x${c.evm.bytecode.object}`,runtime:(c.evm.deployedBytecode?.object||'').length/2,names:mine?.names||null};
    }
    const names=Object.keys(compiled);
    if(!names.length){say('compile-msg','배포할 수 있는 계약이 없어요.');return;}
    const sel=$('contract');sel.replaceChildren(...names.map(n=>el('option',{value:n,textContent:n})));
    const main=names.find(n=>file.startsWith(n))||names[names.length-1];sel.value=main;
    say('compile-msg',`컴파일 성공 · 계약 ${names.length}개${errors.length?` · 경고 ${errors.length}개`:''}`);
    selectContract();
  }catch(e){say('compile-msg',e.message);}
  finally{$('compile').disabled=false;}
}
function selectContract(){
  current=$('contract').value;const c=compiled[current];if(!c)return;
  $('s-result').hidden=false;$('s-deploy').hidden=false;
  const big=c.runtime>24576;
  say('sizes',`배포 코드 ${((c.bytecode.length-2)/2).toLocaleString()} B · 실행 코드 ${c.runtime.toLocaleString()} B${big?' (24KB 한도 초과: 배포가 거절될 수 있어요)':''}`);
  $('abi').textContent=JSON.stringify(c.abi,null,1);
  renderCtor(c.abi);say('deploy-msg','');$('review-box').hidden=true;
}
function download(){
  const c=compiled[current];if(!c)return;
  const blob=new Blob([JSON.stringify({contractName:current,compiler:'solc 0.8.28 optimizer 200 evm cancun',abi:c.abi,bytecode:c.bytecode,...(c.names?{names:c.names}:{})},null,2)],{type:'application/json'});
  const a=el('a',{href:URL.createObjectURL(blob),download:`${current}.json`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

// ---------- 입력값 → ABI 값 ----------
function hint(t,unit){
  if(t==='address')return '0x… 또는 이름.ieum';
  if(t==='bool')return 'true / false';
  if(t==='bytes32')return '0x…(64자) 또는 글자 → 자동 해시';
  if(/^u?int/.test(t))return unit?`정수(최소 단위) · "10 ${unit.symbol}" → 토큰 10개 · "1.5 IEUM" → wei`:'정수 · "1.5 IEUM" → wei · "+1h" → 지금부터 1시간 뒤(초)';
  if(t.endsWith(']')||t.startsWith('tuple'))return 'JSON 배열 예: ["0x…", 1]';
  return t;
}
async function parseArg(type,raw,unit){
  const v=raw.trim();
  if(type.endsWith(']')||type.startsWith('tuple')){try{return JSON.parse(v);}catch{throw new Error(`${type} 은(는) JSON 형식으로 넣어 주세요.`);}}
  if(type==='address'){
    if(/^0x[0-9a-fA-F]{40}$/.test(v))return ethers.getAddress(v);
    if(/\.ieum$/i.test(v)||/^[a-z0-9-]{3,}$/i.test(v)){
      const r=await fetch(`/api/names/lookup?name=${encodeURIComponent(v)}`).then(x=>x.json()).catch(()=>({}));
      if(r.active&&r.address)return ethers.getAddress(r.address);
    }
    throw new Error(`주소가 아니에요: ${v||'(빈칸)'}`);
  }
  if(type==='bool'){if(/^(true|1|예|네)$/i.test(v))return true;if(/^(false|0|아니오)?$/i.test(v))return false;throw new Error('bool 은 true / false');}
  if(/^u?int\d*$/.test(type)){
    const m=/^(\d+(?:\.\d+)?)\s*([^\s\d.]+)$/.exec(v);
    if(m){
      if(/^ieum$/i.test(m[2]))return ethers.parseEther(m[1]);
      // 토큰 계약이면 "10 DTC"·"10개" 를 decimals 만큼 곱해 준다.
      if(unit&&(m[2].toLowerCase()===unit.symbol.toLowerCase()||m[2]==='개'))return ethers.parseUnits(m[1],unit.decimals);
      throw new Error(`단위를 모르겠어요: ${m[2]} (IEUM${unit?` 또는 ${unit.symbol}`:''})`);
    }
    const rel=/^\+(\d+)\s*([smhd])$/i.exec(v);if(rel)return BigInt(Math.floor(Date.now()/1000)+Number(rel[1])*{s:1,m:60,h:3600,d:86400}[rel[2].toLowerCase()]);
    if(!/^-?\d+$/.test(v))throw new Error(`${type} 에는 정수를 넣어 주세요.`);return BigInt(v);
  }
  if(type==='bytes32'){if(/^0x[0-9a-fA-F]{64}$/.test(v))return v;if(!v)return ethers.ZeroHash;return ethers.id(v);}
  if(/^bytes\d*$/.test(type)){if(!v)return '0x';if(!/^0x([0-9a-fA-F]{2})*$/.test(v))throw new Error(`${type} 은(는) 0x로 시작하는 16진수`);return v;}
  return v;
}
function inputsFor(params,prefix,unit,names){
  return params.map((p,i)=>el('label',{},`${nm(names,p.name)||`arg${i}`} `,el('span',{className:'type'},p.type),el('input',{id:`${prefix}-${i}`,placeholder:hint(p.type,unit),spellcheck:false})));
}
async function readArgs(params,prefix,unit){
  const out=[];for(let i=0;i<params.length;i++)out.push(await parseArg(params[i].type,$(`${prefix}-${i}`).value,unit));return out;
}
function valueInput(prefix){return el('label',{},'함께 보낼 IEUM ',el('input',{id:`${prefix}-value`,placeholder:'0',inputMode:'decimal'}));}
function readValue(prefix){const v=$(`${prefix}-value`)?.value.trim();return v?ethers.parseEther(v):0n;}

function renderCtor(abi){
  const ctor=abi.find(x=>x.type==='constructor');const box=$('ctor');box.replaceChildren();
  const t=TEMPLATES.find(x=>x.id===current||($('file').value===`${x.id}.${x.ext}`));
  if(ctor?.inputs?.length){box.append(el('p',{className:'muted'},`생성자 인자${t?.args?` · ${t.args}`:''}`),...inputsFor(ctor.inputs,'ctor',null,compiled[current]?.names));}
  if(ctor?.stateMutability==='payable')box.append(valueInput('ctor'));
}

// ---------- 지갑 ----------
let wallet=null,pq=null,idle=null,failures=0,lockedUntil=0;
const lock=()=>{wallet=null;pq=null;renderWallet();};
// 계약 안에서 msg.sender가 되는 ieum1의 0x 별칭(개인키 없음, ieum1 키로만 움직임)
const sender=()=>pq?PQ.pqEvmAlias(pq.address):null;
const getBal=async a=>BigInt(await provider.send('eth_getBalance',[a,'latest']));
function touch(){if(!wallet)return;clearTimeout(idle);idle=setTimeout(lock,IDLE_MS);}
function renderWallet(){
  const box=$('wallet-box');box.replaceChildren();const saved=load(WALLET_STORE,null);
  if(!saved?.keystore){box.append(el('p',{},'배포·쓰기에는 웹 지갑이 필요해요. ',el('a',{href:'/wallet'},'웹 지갑 만들기'),' 후 수도꼭지로 IEUM을 조금 받아 오세요.'));return;}
  if(wallet){
    const bal=el('span',{className:'muted',id:'wallet-balance'},'잔액 확인 중…');
    box.append(el('p',{},'지갑 ',el('code',{},short(pq.address)),' · 계약에서 보이는 주소 ',el('code',{},sender()),' '),bal,
      el('button',{type:'button',className:'ghost small',textContent:'잔액 새로고침',onclick:refreshBalance}),' ',
      el('button',{type:'button',className:'ghost small',textContent:'잠그기',onclick:lock}));
    refreshBalance();
    return;
  }
  const pw=el('input',{type:'password',id:'unlock-pw',autocomplete:'current-password',placeholder:'웹 지갑 비밀번호'});
  const msg=el('span',{className:'muted',id:'unlock-msg'});
  const go=el('button',{type:'button',className:'primary',textContent:'지갑 열기'});
  const open=async()=>{
    if(Date.now()<lockedUntil){msg.textContent=`잠시 후 다시 시도해 주세요. (${Math.ceil((lockedUntil-Date.now())/1000)}초)`;return;}
    go.disabled=true;
    try{
      const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,pw.value,p=>{msg.textContent=`여는 중… ${Math.round(p*100)}%`;});failures=0;
      if(!w.mnemonic){msg.textContent='복구 문구가 없는 지갑이라 ieum1 계정을 만들 수 없어요. 웹 지갑에서 복구 문구로 다시 가져와 주세요.';return;}
      wallet=w;pq=PQ.pqAccountFromMnemonic(w.mnemonic.phrase);touch();renderWallet();
    }
    catch{failures++;if(failures>=5)lockedUntil=Date.now()+30_000*2**Math.min(4,failures-5);msg.textContent='비밀번호가 맞지 않아요.';}
    finally{go.disabled=false;pw.value='';}
  };
  go.onclick=open;pw.onkeydown=e=>{if(e.key==='Enter')open();};
  box.append(el('p',{},'지갑 ',el('code',{},short(saved.address)),' (잠김)'),el('div',{className:'row gap'},pw,go),msg);
}
let balanceSeq=0;
async function refreshBalance(){
  const bal=$('wallet-balance');if(!bal||!pq)return;const n=++balanceSeq,address=pq.address;
  bal.textContent='잔액 확인 중…';
  try{
    const [own,al]=await Promise.all([getBal(address),getBal(sender())]);
    if(n===balanceSeq&&pq?.address===address)bal.textContent=` 잔액 ${fmt(own+al)} IEUM `;
  }catch{if(n===balanceSeq)bal.textContent='잔액을 불러오지 못했어요. ';}
}
function needWallet(){if(!pq)throw new Error('먼저 4번 칸에서 지갑을 열어 주세요.');touch();}

function revertReason(e,iface){
  const data=e?.data||e?.info?.error?.data||e?.error?.data;
  if(iface&&typeof data==='string'&&data.length>=10){try{const p=iface.parseError(data);if(p)return `${p.name}(${p.args.map(String).join(', ')})`;}catch{}}
  if(typeof data==='string'&&data.startsWith('0x08c379a0')){try{return ethers.AbiCoder.defaultAbiCoder().decode(['string'],`0x${data.slice(10)}`)[0];}catch{}}
  return e?.shortMessage||e?.info?.error?.message||e?.message||String(e);
}
async function estimate(req,iface){
  try{return BigInt(await provider.send('eth_estimateGas',[{from:req.from,to:req.to,data:req.data,value:ethers.toQuantity(req.value||0n)}]));}
  catch(e){throw new Error(`실행하면 되돌려져요: ${revertReason(e,iface)}`);}
}
// ieum1 계정의 PqEvm 거래. 가스는 별칭 주소로 추정하고, 서명·calldata 바이트 요금만큼 가스를 더 잡는다(웹 지갑과 같은 계산).
async function signAndSend(tx,msgId,iface){
  needWallet();
  const from=sender(),req={from,to:tx.to||undefined,data:tx.data||'0x',value:BigInt(tx.value||0)};
  const [estimated,q,own,al,nonce]=await Promise.all([estimate(req,iface),provider.send('ieum_feeQuote',[{address:pq.address}]).catch(()=>({})),getBal(pq.address),getBal(from),
    provider.send('eth_getTransactionCount',[pq.address,'pending']).then(n=>Number(BigInt(n)))]);
  const rate=BigInt(q.baseFeePerByte||GWEI),gasPrice=rate>GWEI?rate:GWEI;
  const byteFee=PQ.quoteFee(q,PQ.ML_DSA44_SIGNATURE_HEX,BigInt(req.data.replace(/^0x/,'').length));
  const gasLimit=estimated*12n/10n+(byteFee+gasPrice-1n)/gasPrice;
  if(own+al<req.value+gasLimit*gasPrice)throw new Error(`잔액이 부족해요. (보유 ${fmt(own+al)} IEUM, 필요 약 ${fmt(req.value+gasLimit*gasPrice)} IEUM)`);
  const signed=PQ.signPqEvm(pq,{to:tx.to||'',value:req.value,nonce,data:req.data,gasLimit,gasPrice});
  const hash=await provider.send('ieum_sendSignedTransaction',[JSON.parse(signed.raw)])||signed.expectedHash;
  say(msgId,`보냈어요. 블록에 담기길 기다리는 중… ${short(hash)}`);
  let receipt=null;for(let i=0;i<45&&!receipt;i++){await new Promise(r=>setTimeout(r,2000));receipt=await provider.send('eth_getTransactionReceipt',[hash]).catch(()=>null);}
  const msg=$(msgId);msg.textContent=!receipt?'아직 처리 중이에요. ':receipt.status==='0x1'?'완료 ':'실패했어요. ';
  msg.append(el('a',{href:`/tx/${hash}`,target:'_blank',rel:'noopener',textContent:'거래 보기'}));
  refreshBalance();
  return {hash,receipt};
}

// ---------- 배포 ----------
async function deployData(){
  const c=compiled[current];const iface=new ethers.Interface(c.abi);const ctor=c.abi.find(x=>x.type==='constructor');
  const args=ctor?.inputs?.length?await readArgs(ctor.inputs,'ctor'):[];
  return {iface,data:ethers.concat([c.bytecode,iface.encodeDeploy(args)]),value:ctor?.stateMutability==='payable'?readValue('ctor'):0n};
}
// ---------- 배포 전 자동 검사(1.0.0.74) ----------
// 서버가 시뮬레이션 가스·실행 코드 크기·위험 명령·소스 규칙으로 판정한다. 걸리면 배포 대신 유료 검토를 신청한다.
const langOf=()=>$('file').value.endsWith('.ieum')?'ieum':'solidity';
async function riskCheck(data){
  const r=await fetch('/api/contract-review/assess',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({data,from:pq?.address||undefined,source:$('code').value,lang:langOf()})});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'자동 검사를 하지 못했어요.');
  renderRisk(d,data);return d;
}
function renderRisk(v,data){
  const box=$('review-box');box.hidden=false;box.className=`review-box ${v.verdict}`;
  if(v.verdict==='ok'){box.replaceChildren(el('p',{},v.approved?'검토에서 승인된 코드예요. 배포할 수 있어요.':'자동 검사 통과: 바로 배포할 수 있어요.'));return;}
  const list=el('ul',{},...v.reasons.map(x=>el('li',{},el('b',{},x.title),el('br'),x.why,el('br'),el('span',{className:'muted'},'고치는 방법: ',x.fix))));
  if(v.verdict==='fail'){box.replaceChildren(el('p',{},el('b',{},'배포할 수 없어요.'),' 아래 문제를 고친 뒤 다시 컴파일해 주세요.'),list);return;}
  const msg=el('p',{className:'muted'});
  const btn=el('button',{type:'button',className:'primary',textContent:'검토 요청 (19 USDT)'});
  btn.onclick=async()=>{
    btn.disabled=true;msg.textContent='신청 중…';
    try{
      const c=compiled[current];
      const r=await fetch('/api/proof/account/reviews',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
        body:JSON.stringify({bytecode:c.bytecode,deployData:data,source:$('code').value,lang:langOf(),name:current,from:pq?.address||undefined})});
      const d=await r.json().catch(()=>({}));
      if(r.status===401){msg.replaceChildren('AAH 로그인 후 다시 눌러 주세요. ',el('a',{href:`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`,target:'_blank',rel:'noopener'},'AAH 로그인 (새 창)'));return;}
      if(!r.ok)throw new Error(d.error||'신청하지 못했어요.');
      msg.replaceChildren('신청했어요. ',el('a',{href:'/proof/api#review-card'},'검토 결제·진행 보기'),'에서 결제하면 검토가 시작돼요.');
    }catch(e){msg.textContent=e.message;}finally{btn.disabled=false;}
  };
  box.replaceChildren(el('p',{},el('b',{},'검토가 필요한 계약이에요.'),' 아래 이유로 바로 배포할 수 없어요. 고쳐서 다시 컴파일하거나, 검토를 받아 승인되면 배포할 수 있어요.'),list,btn,msg);
}
async function simulate(){
  try{
    const {iface,data,value}=await deployData();
    const v=await riskCheck(data);if(v.verdict!=='ok')return say('deploy-msg','자동 검사에 걸렸어요. 아래 내용을 확인해 주세요.');const from=sender()||ethers.ZeroAddress;
    const [gas,q]=await Promise.all([estimate({from,data,value},iface),provider.send('ieum_feeQuote',[{address:from}]).catch(()=>({}))]);
    const rate=BigInt(q.baseFeePerByte||GWEI),gasPrice=rate>GWEI?rate:GWEI;
    const bytes=PQ.quoteFee(q,PQ.ML_DSA44_SIGNATURE_HEX,BigInt(ethers.dataLength(data)*2));
    say('deploy-msg',`시뮬레이션 성공 · 예상 가스 ${gas.toLocaleString()} · 예상 수수료 ${fee(gas*12n/10n*gasPrice+bytes)} (서명·코드 바이트 요금 포함)`);
  }catch(e){say('deploy-msg',e.message);}
}
async function deploy(){
  $('deploy').disabled=true;
  try{
    const {iface,data,value}=await deployData();
    const v=await riskCheck(data);if(v.verdict!=='ok'){say('deploy-msg','자동 검사에 걸렸어요. 아래 내용을 확인해 주세요.');return;}
    const {hash,receipt}=await signAndSend({data,value},'deploy-msg',iface);
    if(receipt?.status==='0x1'&&receipt.contractAddress){
      const address=ethers.getAddress(receipt.contractAddress);
      const list=load(DEPLOY_STORE,[]).filter(x=>x.address!==address);
      list.unshift({address,name:current,abi:compiled[current].abi,names:compiled[current].names||null,tx:hash,at:Date.now(),by:sender()});save(DEPLOY_STORE,list.slice(0,30));
      renderMine();openContract(address,compiled[current].abi,current,compiled[current].names);
      $('deploy-msg').prepend(`배포 완료 ${short(address)} · `);
    }
  }catch(e){say('deploy-msg',e.message);}
  finally{$('deploy').disabled=false;}
}

// ---------- 계약 다루기 ----------
let target=null;
function renderMine(){
  const list=load(DEPLOY_STORE,[]);const ul=$('mine');ul.replaceChildren();
  if(!list.length){ul.append(el('li',{className:'muted'},'아직 배포한 계약이 없어요.'));return;}
  for(const d of list)ul.append(el('li',{},
    el('b',{},d.name),' ',el('code',{},short(d.address)),' ',el('span',{className:'muted'},new Date(d.at).toLocaleString('ko-KR')),' ',
    el('button',{type:'button',className:'ghost small',textContent:'열기',onclick:()=>openContract(d.address,d.abi,d.name,d.names)}),' ',
    el('button',{type:'button',className:'ghost small',textContent:'목록에서 지우기',onclick:()=>{save(DEPLOY_STORE,load(DEPLOY_STORE,[]).filter(x=>x.address!==d.address));renderMine();}})));
}
async function loadAt(){
  const v=$('at').value.trim();
  if(!/^0x[0-9a-fA-F]{40}$/.test(v))return say('at-msg','계약 주소(0x…40자)를 넣어 주세요.');
  const address=ethers.getAddress(v);const known=load(DEPLOY_STORE,[]).find(x=>x.address===address);
  if(known)return openContract(address,known.abi,known.name,known.names);
  if(compiled[current])return openContract(address,compiled[current].abi,current,compiled[current].names);
  say('at-msg','이 주소의 ABI를 몰라요. 같은 코드를 먼저 컴파일하면 그 ABI로 열어요.');
}
async function openContract(address,abi,name,names=null){
  $('at').value=address;
  const code=await provider.getCode(address).catch(()=>'0x');
  if(code==='0x'){say('at-msg','이 주소에는 계약 코드가 없어요.');$('fns').replaceChildren();return;}
  target={address,abi,name,names,iface:new ethers.Interface(abi),unit:await tokenUnit(address,abi)};
  say('at-msg',`${name} @ ${address}${target.unit?` · 토큰 ${target.unit.symbol} (소수 ${target.unit.decimals}자리)`:''}`);
  const fns=abi.filter(x=>x.type==='function');const box=$('fns');box.replaceChildren();
  const reads=fns.filter(f=>['view','pure'].includes(f.stateMutability)),writes=fns.filter(f=>!['view','pure'].includes(f.stateMutability));
  box.append(el('h3',{},`읽기 ${reads.length}`),...reads.map(fnCard),el('h3',{},`쓰기 ${writes.length}`),...writes.map(fnCard));
  $('events').replaceChildren(el('li',{className:'muted'},'최근 이벤트를 불러오는 중…'));loadEvents();
}
// decimals()·symbol() 이 있으면 토큰으로 보고 금액 입력·표시에 그 단위를 쓴다.
async function tokenUnit(address,abi){
  const has=n=>abi.some(x=>x.type==='function'&&x.name===n&&!x.inputs.length&&['view','pure'].includes(x.stateMutability));
  if(!has('decimals')||!has('symbol'))return null;
  try{
    const iface=new ethers.Interface(abi),call=async n=>iface.decodeFunctionResult(n,await provider.send('eth_call',[{to:address,data:iface.encodeFunctionData(n)},'latest']))[0];
    const [decimals,symbol]=await Promise.all([call('decimals'),call('symbol')]);
    const d=Number(decimals);return Number.isInteger(d)&&d>=0&&d<=36&&String(symbol).trim()?{decimals:d,symbol:String(symbol).trim().slice(0,16)}:null;
  }catch{return null;}
}
function fnCard(f,idx){
  const read=['view','pure'].includes(f.stateMutability);const key=`fn-${f.name}-${f.inputs.length}-${read?'r':'w'}-${idx}`;
  const out=el('pre',{className:'code out',hidden:true});const msg=el('p',{className:'muted',id:`${key}-msg`});
  const card=el('details',{className:'fn'},el('summary',{},el('b',{},nm(target.names,f.name)),' ',el('span',{className:'type'},`(${f.inputs.map(i=>`${i.type} ${nm(target.names,i.name)}`.trim()).join(', ')})${f.outputs?.length?` → ${f.outputs.map(o=>o.type).join(', ')}`:''}`),f.stateMutability==='payable'?el('span',{className:'tag'},'payable'):null));
  card.append(...inputsFor(f.inputs,key,target.unit,target.names));if(f.stateMutability==='payable')card.append(valueInput(key));
  const run=async(send)=>{
    out.hidden=true;msg.textContent='';
    try{
      const frag=ethers.FunctionFragment.from(f);const args=await readArgs(f.inputs,key,target.unit);const data=target.iface.encodeFunctionData(frag,args);const value=f.stateMutability==='payable'?readValue(key):0n;
      if(!send){
        const from=sender()||ethers.ZeroAddress;
        let raw;try{raw=await provider.send('eth_call',[{from,to:target.address,data,value:ethers.toQuantity(value)},'latest']);}catch(e){throw new Error(`되돌려져요: ${revertReason(e,target.iface)}`);}
        const res=target.iface.decodeFunctionResult(frag,raw);
        out.textContent=f.outputs.length?f.outputs.map((o,i)=>`${nm(target.names,o.name)||`[${i}]`} (${o.type}) = ${show(res[i],o.type)}`).join('\n'):'(반환값 없음) 실행하면 성공해요.';out.hidden=false;return;
      }
      const {receipt}=await signAndSend({to:target.address,data,value},`${key}-msg`,target.iface);
      if(receipt)showLogs(receipt.logs,true);
    }catch(e){msg.textContent=e.message;}
  };
  card.append(el('div',{className:'row gap'},
    read?el('button',{type:'button',className:'primary',textContent:'읽기',onclick:()=>run(false)}):el('button',{type:'button',className:'ghost',textContent:'시뮬레이션',onclick:()=>run(false)}),
    read?null:el('button',{type:'button',className:'primary',textContent:'보내기(서명)',onclick:()=>run(true)})),out,msg);
  return card;
}
function show(v,type){
  if(typeof v==='bigint'){
    // 토큰 계약이면 토큰 단위로, 아니면 IEUM(18자리)으로 어림값을 붙인다.
    const u=target?.unit,d=u?u.decimals:18;
    if(/^uint/.test(type)&&d>0&&v>=10n**BigInt(Math.max(0,d-3)))return `${v} (≈ ${ethers.formatUnits(v,d)} ${u?u.symbol:'IEUM'})`;
    return v.toString();
  }
  if(Array.isArray(v)||(v&&typeof v.toArray==='function'))return JSON.stringify(Array.from(v.toArray?v.toArray():v),(k,x)=>typeof x==='bigint'?x.toString():x);
  return String(v);
}
function showLogs(logs,prepend){
  const ul=$('events');if(!prepend)ul.replaceChildren();if(ul.firstChild?.classList?.contains('muted'))ul.replaceChildren();
  const items=[];
  for(const log of logs){
    if(ethers.getAddress(log.address)!==target.address)continue;
    let parsed=null;try{parsed=target.iface.parseLog({topics:log.topics,data:log.data});}catch{}
    const block=log.blockNumber?Number(BigInt(log.blockNumber)):'';
    items.push(el('li',{},el('b',{},parsed?nm(target.names,parsed.name):'알 수 없는 이벤트'),' ',el('span',{className:'muted'},`#${block}`),el('pre',{className:'code'},parsed?parsed.fragment.inputs.map((p,i)=>`${nm(target.names,p.name)||i} = ${show(parsed.args[i],p.type)}`).join('\n'):log.data)));
  }
  if(!items.length&&!ul.children.length)ul.append(el('li',{className:'muted'},'이벤트가 없어요.'));
  prepend?ul.prepend(...items.reverse()):ul.append(...items.reverse());
}
async function loadEvents(){
  try{
    const head=Number(BigInt(await provider.send('eth_blockNumber',[])));
    const logs=await provider.send('eth_getLogs',[{address:target.address,fromBlock:ethers.toQuantity(Math.max(0,head-5000)),toBlock:'latest'}]);
    showLogs(logs.slice(-30),false);
  }catch{$('events').replaceChildren(el('li',{className:'muted'},'이벤트를 불러오지 못했어요.'));}
}

// ---------- 서명 도구 ----------
async function signHash(){
  const out=$('sig-out');out.hidden=false;
  try{
    needWallet();const h=$('sig-hash').value.trim();
    if(!/^0x[0-9a-fA-F]{64}$/.test(h))throw new Error('0x로 시작하는 64자리 해시를 넣어 주세요.');
    const sig=await wallet.signMessage(ethers.getBytes(h));
    out.textContent=`서명자 ${wallet.address}\n서명 ${sig}`;
  }catch(e){out.textContent=e.message;}
}

// ---------- 시작 ----------
async function useTemplate(t){
  if(templateLoading)return;
  if($('code').value.trim()&&!confirmReplace())return;
  // 다른 코드의 컴파일 결과·배포 칸이 남아 있으면 헷갈리므로 숨긴다.
  compiled={};current=null;$('s-result').hidden=true;$('s-deploy').hidden=true;$('diag').replaceChildren();
  templateLoading=(async()=>{
    if(!t.id){$('code').value=BLANK;$('file').value='Hello.sol';}
    else{
      const ext=t.ext||'sol',r=await fetch(`/dev/templates/${t.id}.${ext}`).catch(()=>null);
      if(!r?.ok){say('compile-msg','템플릿을 불러오지 못했어요.');return false;}
      $('code').value=await r.text();$('file').value=`${t.id}.${ext}`;
    }
    save(DRAFT_STORE,{file:$('file').value,code:$('code').value});dirty=false;return true;
  })();
  let ok=false;try{ok=await templateLoading;}finally{templateLoading=null;}
  if(ok){await compile();if(compiled[current])say('compile-msg',`${t.title} 템플릿을 불러와 컴파일했어요. 4번 칸에서 생성자 값을 넣고 배포해 보세요.`);}
}
let dirty=false;
function confirmReplace(){if(!dirty)return true;const ok=window.confirm('지금 코드를 템플릿으로 바꿀까요? 작성한 내용은 사라져요.');if(ok)dirty=false;return ok;}

function init(){
  const rpc=`${location.origin}/rpc`;say('rpc-url',rpc);for(const s of document.querySelectorAll('.rpc'))s.textContent=rpc;
  $('templates').append(...TEMPLATES.map(t=>el('button',{type:'button',className:'tpl',onclick:()=>useTemplate(t)},el('span',{className:'tag'},t.tag),el('b',{},t.title),el('span',{className:'muted'},t.desc))));
  const draft=load(DRAFT_STORE,null);$('code').value=draft?.code||BLANK;$('file').value=draft?.file||'Hello.sol';
  $('code').addEventListener('input',()=>{dirty=true;});
  $('code').addEventListener('keydown',e=>{
    if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();const t=e.target,s=t.selectionStart;t.setRangeText('    ',s,t.selectionEnd,'end');dirty=true;}
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();compile();}
  });
  $('compile').onclick=compile;$('contract').onchange=selectContract;$('download').onclick=download;
  $('simulate').onclick=simulate;$('deploy').onclick=deploy;$('load-at').onclick=loadAt;$('sign').onclick=signHash;
  document.addEventListener('pointerdown',touch);document.addEventListener('keydown',touch);
  renderWallet();renderMine();startWorker();
}
init();
