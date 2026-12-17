// 양자 위험 주소 확인(1.0.0.62, 결과 공유 1.0.0.63). 서버(/api/quantum/check)가 코드로 돌려준 결과를 페이지 언어(한·영·일·중)로 보여 줍니다.
(()=>{
const $=id=>document.getElementById(id);
const LANG=location.pathname.match(/^\/(en|ja|zh)\//)?.[1]||'ko',EN=LANG!=='ko';
const TJ={
  checking:'ブロックチェーンを確認しています…',invalid:'ビットコイン（1・3・bc1）またはイーサリアム（0x）のアドレスを入力してください。',fail:'今はブロックチェーン情報を取得できませんでした。しばらくしてからもう一度お試しください。',
  risk:{high:'リスク高',medium:'リスク中',low:'リスク低',none:'危険な資金なし',unknown:'判断できません'},
  title:{high:'公開鍵が露出していて、残高があります',medium:'公開鍵は露出していますが、今は残高がありません',low:'残高はありますが、公開鍵はまだ隠れています',none:'まだ使われていないアドレスです',unknown:'コントラクトウォレットです'},
  summary:{high:'十分に大きな量子コンピュータが現れたら、最初に狙われうる状態です。',medium:'このアドレスで新しく資金を受け取らず、新しいアドレスを使ってください。',low:'このままが安全です。このアドレスから送金しない限り、公開鍵は隠れたままです。',none:'露出した公開鍵も、危険な資金もありません。',unknown:'コントラクトウォレットは所有者の鍵の設定によって変わるため、このツールでは判断できません。'},
  chain:'チェーン',type:'アドレスの種類',exposed:'公開鍵の露出',balance:'残高',activity:'取引',yes:'はい',no:'いいえ',
  types:{p2pkh:'P2PKH（レガシー、1…）',p2sh:'P2SH（スクリプト、3…）',p2wpkh:'P2WPKH（SegWit、bc1q…）',p2wsh:'P2WSH（SegWitスクリプト、bc1q…）',p2tr:'Taproot（bc1p…）',eoa:'通常アカウント（EOA）',contract:'コントラクト'},
  btcAct:(r,s)=>`受取 ${r}回 · 送金 ${s}回`,ethAct:n=>`送信した取引 ${n}件`,
  reasons:{'taproot-key':'Taprootアドレスはアドレス自体に公開鍵が含まれています。','spent-reveals-key':'このアドレスから送金したことがあるため、公開鍵がブロックチェーンに残っています。','sent-reveals-key':'このアカウントは取引を送信したことがあるため、署名から公開鍵を復元できます。','received-only':'まだ受け取りだけなので、公開鍵はハッシュの裏に隠れています。','unused':'まだ取引がありません。','reused':'このアドレスで何度も受け取っています（アドレスの再利用）。','contract':'鍵で動くアカウントではなく、スマートコントラクトです。','delegated':'コントラクトのコードに委任（EIP-7702）していますが、依然として鍵で動くアカウントです。'},
  share:{text:{high:'私の暗号資産アドレスの量子リスクは「高い」でした。あなたのアドレスもチェック:',medium:'私の暗号資産アドレスの量子リスクは「中程度」でした。あなたのアドレスもチェック:',low:'私の暗号資産アドレスの量子リスクは「低い」でした。あなたのアドレスもチェック:',none:'暗号資産アドレスの量子リスクをチェックしました。あなたのアドレスもチェック:'},copied:'リンクをコピーしました。',copyFail:'コピーできませんでした。アドレスバーのリンクをコピーしてください。'},
  advice:{high:['一度も送金していない新しいアドレスへ資金を移すことを検討してください。','ビットコインとイーサリアムの耐量子移行計画を引き続き見守ってください。'],medium:['このアドレスを受け取りに再利用しないでください。'],low:['このアドレスから送金するときは、残高をすべて新しいアドレスへ移しましょう。'],none:[],unknown:['コントラクトウォレットの所有者の鍵の安全性を確認してください。']},
};
const TZ={
  checking:'正在查询区块链…',invalid:'请输入比特币（1、3、bc1）或以太坊（0x）地址。',fail:'暂时无法读取区块链数据，请稍后再试。',
  risk:{high:'高风险',medium:'中风险',low:'低风险',none:'无风险资金',unknown:'无法判断'},
  title:{high:'公钥已暴露，且地址有余额',medium:'公钥已暴露，但目前没有余额',low:'有余额，但公钥仍然隐藏',none:'这个地址还没有被使用',unknown:'这是一个合约钱包'},
  summary:{high:'一旦出现足够大的量子计算机，这样的地址会是最先被攻击的目标之一。',medium:'不要再用这个地址收款，请改用新地址。',low:'保持现状即可：只要不从这个地址发送，公钥就会一直隐藏。',none:'没有暴露的公钥，也没有面临风险的资金。',unknown:'合约钱包取决于其所有者密钥的设置，本工具无法判断。'},
  chain:'链',type:'地址类型',exposed:'公钥是否暴露',balance:'余额',activity:'交易',yes:'是',no:'否',
  types:{p2pkh:'P2PKH（传统，1…）',p2sh:'P2SH（脚本，3…）',p2wpkh:'P2WPKH（隔离见证，bc1q…）',p2wsh:'P2WSH（隔离见证脚本，bc1q…）',p2tr:'Taproot（bc1p…）',eoa:'普通账户（EOA）',contract:'合约'},
  btcAct:(r,s)=>`收到 ${r} 次 · 发送 ${s} 次`,ethAct:n=>`发出交易 ${n} 笔`,
  reasons:{'taproot-key':'Taproot地址本身包含公钥。','spent-reveals-key':'这个地址发送过币，所以公钥已留在区块链上。','sent-reveals-key':'这个账户发出过交易，可以从签名中恢复公钥。','received-only':'目前只收过币，公钥仍藏在哈希后面。','unused':'还没有交易。','reused':'这个地址收过多次款（地址重复使用）。','contract':'这是智能合约，不是由密钥控制的账户。','delegated':'该账户委托给了合约代码（EIP-7702），但仍由其密钥控制。'},
  share:{text:{high:'我的加密地址量子风险为“高”。也来检测你的地址:',medium:'我的加密地址量子风险为“中”。也来检测你的地址:',low:'我的加密地址量子风险为“低”。也来检测你的地址:',none:'我检测了我的加密地址的量子风险。也来检测你的地址:'},copied:'链接已复制。',copyFail:'无法复制，请复制地址栏中的链接。'},
  advice:{high:['考虑把资金转到从未发送过的新地址。','持续关注比特币和以太坊的抗量子迁移计划。'],medium:['不要再用这个地址收款。'],low:['如果要从这个地址发送，最好把全部余额转到新地址。'],none:[],unknown:['请检查合约钱包所有者密钥的安全性。']},
};
const T=LANG==='ja'?TJ:LANG==='zh'?TZ:EN?{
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
  shareSetup(r.risk);watchSetup(r.risk);window.ieumFunnel?.('check');
  $('qc-result').scrollIntoView({behavior:'smooth',block:'nearest'});
}
// 공유: 주소는 넣지 않고 위험도(r)만 링크에 담습니다. 판단 불가(계약)는 공유 버튼을 숨깁니다.
function shareSetup(risk){
  const box=document.querySelector('.qc-share'),note=document.querySelector('.qc-share-note'),ok=risk!=='unknown';box.hidden=note.hidden=!ok;if(!ok)return;
  // 어디서 공유했는지 출처를 나눠 사용 흐름 통계에 share-x·share-threads 등으로 잡는다(1.0.0.76).
  const link=via=>`${location.origin}${location.pathname}?r=${risk}&utm_source=share-${via}`,text=T.share.text[risk],url=link('native');
  $('qc-x').href=`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link('x'))}`;
  $('qc-th').href=`https://www.threads.net/intent/post?text=${encodeURIComponent(`${text} ${link('threads')}`)}`;
  $('qc-tg').href=`https://t.me/share/url?url=${encodeURIComponent(link('tg'))}&text=${encodeURIComponent(text)}`;
  $('qc-share').hidden=!navigator.share;$('qc-share').onclick=()=>navigator.share({title:document.title,text,url}).catch(()=>{});
  $('qc-copy').onclick=()=>navigator.clipboard?.writeText(`${text} ${link('copy')}`).then(()=>$('qc-share-msg').textContent=T.share.copied,()=>$('qc-share-msg').textContent=T.share.copyFail);
  $('qc-share-msg').textContent='';
}
// 감시 권유: 주소는 URL에 넣지 않고 이 탭의 sessionStorage로만 /proof/api에 넘깁니다(로그인 다녀와도 같은 탭이면 남음).
let lastAddress='';
function watchSetup(risk){
  const box=$('qc-watch');box.hidden=risk==='unknown';
  $('qc-watch-go').onclick=()=>{try{sessionStorage.setItem('ieum-qw-prefill',lastAddress);}catch{}location.href='/proof/api#qwatch-card';};
}
async function check(address){
  address=address.trim();if(!address)return;lastAddress=address;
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
