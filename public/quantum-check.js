// 양자 위험 주소 확인(1.0.0.62, 결과 공유 1.0.0.63). 서버(/api/quantum/check)가 코드로 돌려준 결과를 페이지 언어(한국어·영어)로 보여 줍니다.
(()=>{
const $=id=>document.getElementById(id);
const EN=location.pathname.startsWith('/en/');
const T=EN?{
  checking:'Checking the blockchain…',invalid:'Enter a Bitcoin (1, 3, bc1) or Ethereum (0x) address.',fail:'Could not read the blockchain right now. Please try again shortly.',
  risk:{high:'High risk',medium:'Medium risk',low:'Low risk',none:'No funds at risk',unknown:'Cannot judge'},
  title:{high:'The public key is exposed and the address holds funds',medium:'The public key is exposed, but there are no funds now',low:'Funds are here, and the public key is still hidden',none:'This address has not been used yet',unknown:'This is a contract wallet'},
  summary:{high:'If a large enough quantum computer appears, an address like this is among the first that could be targeted.',medium:'Do not send new funds to this address. Use a fresh address instead.',low:'Keep it this way: as long as you never send from this address, the public key stays hidden.',none:'No public key has been revealed and there are no funds.',unknown:'Contract wallets depend on how their owner keys are set up, so this tool cannot judge them.'},
  chain:'Chain',type:'Address type',exposed:'Public key exposed',balance:'Balance',activity:'Activity',yes:'Yes',no:'No',
  types:{p2pkh:'P2PKH (legacy, 1…)',p2sh:'P2SH (script, 3…)',p2wpkh:'P2WPKH (SegWit, bc1q…)',p2wsh:'P2WSH (SegWit script, bc1q…)',p2tr:'Taproot (bc1p…)',eoa:'Account (EOA)',contract:'Contract'},
  btcAct:(r,s)=>`received ${r} times · spent ${s} times`,ethAct:n=>`sent ${n} transactions`,
  reasons:{'taproot-key':'Taproot addresses contain a public key in the address itself.','spent-reveals-key':'Coins have been sent from this address, so its public key is on the blockchain.','sent-reveals-key':'This account has sent transactions, so its public key can be recovered from the signatures.','received-only':'It has only received so far, so the public key is still hidden behind a hash.','unused':'No transactions yet.','reused':'This address has received more than once (address reuse).','contract':'This is a smart contract, not a key-based account.','delegated':'This account delegates to contract code (EIP-7702) but is still controlled by its key.'},
  share:{text:{high:'My crypto address has HIGH quantum risk. Check yours:',medium:'My crypto address has MEDIUM quantum risk. Check yours:',low:'My crypto address has LOW quantum risk. Check yours:',none:'Checked my crypto address for quantum risk. Check yours:'},copied:'Link copied.',copyFail:'Could not copy. Please copy the address bar.'},
  advice:{high:['Consider moving funds to a fresh address that has never sent coins.','Keep following Bitcoin and Ethereum plans for quantum-resistant migration.'],medium:['Do not reuse this address to receive funds.'],low:['Avoid sending from this address unless you move the whole balance to a fresh address.'],none:[],unknown:['Check the security of the contract wallet\'s owner keys.']},
}:{
  checking:'블록체인을 확인하는 중…',invalid:'비트코인(1·3·bc1) 또는 이더리움(0x) 주소를 넣어 주세요.',fail:'지금은 체인 정보를 가져오지 못했어요. 잠시 후 다시 시도하세요.',
  risk:{high:'위험 높음',medium:'위험 보통',low:'위험 낮음',none:'걸린 돈 없음',unknown:'판단 불가'},
  title:{high:'공개키가 드러났고 잔액이 있어요',medium:'공개키는 드러났지만 지금 잔액은 없어요',low:'잔액은 있지만 공개키는 아직 감춰져 있어요',none:'아직 쓰지 않은 주소예요',unknown:'계약 지갑이에요'},
  summary:{high:'충분히 큰 양자컴퓨터가 생기면 가장 먼저 노릴 수 있는 상태예요.',medium:'이 주소로 새로 돈을 받지 말고, 새 주소를 쓰세요.',low:'이대로 두면 좋아요. 이 주소에서 보내지 않는 한 공개키는 감춰져 있어요.',none:'드러난 공개키도, 걸린 돈도 없어요.',unknown:'계약 지갑은 소유자 키를 어떻게 두었는지에 따라 달라 이 도구로는 판단할 수 없어요.'},
  chain:'체인',type:'주소 종류',exposed:'공개키 노출',balance:'잔액',activity:'거래',yes:'예',no:'아니요',
  types:{p2pkh:'P2PKH (레거시, 1…)',p2sh:'P2SH (스크립트, 3…)',p2wpkh:'P2WPKH (세그윗, bc1q…)',p2wsh:'P2WSH (세그윗 스크립트, bc1q…)',p2tr:'Taproot (bc1p…)',eoa:'일반 계정 (EOA)',contract:'계약'},
  btcAct:(r,s)=>`받음 ${r}번 · 보냄 ${s}번`,ethAct:n=>`보낸 거래 ${n}건`,
  reasons:{'taproot-key':'Taproot 주소는 주소 자체에 공개키가 들어 있어요.','spent-reveals-key':'이 주소에서 보낸 적이 있어서 공개키가 블록체인에 남아 있어요.','sent-reveals-key':'이 계정에서 거래를 보낸 적이 있어서 서명으로 공개키를 알아낼 수 있어요.','received-only':'아직 받기만 해서 공개키가 해시 뒤에 감춰져 있어요.','unused':'아직 거래가 없어요.','reused':'이 주소로 여러 번 받았어요(주소 재사용).','contract':'키로 움직이는 계정이 아니라 스마트 계약이에요.','delegated':'계약 코드에 위임(EIP-7702)했지만 여전히 키로 움직이는 계정이에요.'},
  share:{text:{high:'내 코인 주소의 양자 위험도는 "높음"이래요. 내 주소도 확인해 보세요:',medium:'내 코인 주소의 양자 위험도는 "보통"이래요. 내 주소도 확인해 보세요:',low:'내 코인 주소의 양자 위험도는 "낮음"이래요. 내 주소도 확인해 보세요:',none:'내 코인 주소 양자 위험을 확인해 봤어요. 내 주소도 확인해 보세요:'},copied:'링크를 복사했어요.',copyFail:'복사하지 못했어요. 주소창의 링크를 복사해 주세요.'},
  advice:{high:['보낸 적 없는 새 주소로 옮기는 것을 생각해 보세요.','비트코인·이더리움의 양자내성 전환 계획을 계속 지켜보세요.'],medium:['이 주소를 다시 받는 데 쓰지 마세요.'],low:['이 주소에서 보낼 때는 잔액 전부를 새 주소로 옮기는 게 좋아요.'],none:[],unknown:['계약 지갑 소유자 키의 보안을 확인하세요.']},
};
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;n.textContent=text;return n;};
function show(r){
  $('qc-result').hidden=false;$('qc-result').dataset.risk=r.risk;
  $('qc-badge').textContent=T.risk[r.risk];$('qc-title').textContent=T.title[r.risk];$('qc-summary').textContent=T.summary[r.risk];
  const rows=[[T.chain,r.chain==='btc'?'Bitcoin':'Ethereum'],[T.type,T.types[r.type]||r.type],[T.exposed,r.exposed==null?'-':r.exposed?T.yes:T.no],[T.balance,`${r.balance} ${r.unit}`],
    [T.activity,r.chain==='btc'?T.btcAct(r.received,r.spent):T.ethAct(r.sent)]];
  $('qc-dl').replaceChildren(...rows.flatMap(([k,v])=>[el('dt',k),el('dd',v)]));
  $('qc-advice').replaceChildren(...[...r.reasons.map(c=>T.reasons[c]).filter(Boolean),...T.advice[r.risk]].map(t=>el('li',t)));
  shareSetup(r.risk);window.ieumFunnel?.('check');
  $('qc-result').scrollIntoView({behavior:'smooth',block:'nearest'});
}
// 공유: 주소는 넣지 않고 위험도(r)만 링크에 담습니다. 판단 불가(계약)는 공유 버튼을 숨깁니다.
function shareSetup(risk){
  const box=document.querySelector('.qc-share'),note=document.querySelector('.qc-share-note'),ok=risk!=='unknown';box.hidden=note.hidden=!ok;if(!ok)return;
  const url=`${location.origin}${location.pathname}?r=${risk}&utm_source=share`,text=T.share.text[risk];
  $('qc-x').href=`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  $('qc-tg').href=`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  $('qc-share').hidden=!navigator.share;$('qc-share').onclick=()=>navigator.share({title:document.title,text,url}).catch(()=>{});
  $('qc-copy').onclick=()=>navigator.clipboard?.writeText(`${text} ${url}`).then(()=>$('qc-share-msg').textContent=T.share.copied,()=>$('qc-share-msg').textContent=T.share.copyFail);
  $('qc-share-msg').textContent='';
}
async function check(address){
  address=address.trim();if(!address)return;
  $('qc-go').disabled=true;$('qc-msg').textContent=T.checking;$('qc-result').hidden=true;
  try{
    // 주소가 서버·프록시 접속 기록(URL)에 남지 않도록 POST 본문으로 보냅니다.
    const r=await fetch('/api/quantum/check',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({address})});const d=await r.json().catch(()=>({}));
    if(r.status===400){$('qc-msg').textContent=T.invalid;return;}
    if(!r.ok){$('qc-msg').textContent=r.status===429&&d.error&&!EN?d.error:T.fail;return;}
    $('qc-msg').textContent='';show(d);
  }catch{$('qc-msg').textContent=T.fail;}
  finally{$('qc-go').disabled=false;}
}
$('qc-form').onsubmit=e=>{e.preventDefault();check($('qc-address').value);};
document.querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>{$('qc-address').value=b.dataset.sample;check(b.dataset.sample);});
})();
