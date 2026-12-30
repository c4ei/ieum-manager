// 내 노드 켜기: 설치 안내, 보상 주소 연결 파일 만들기(웹 지갑으로 브라우저 안에서 서명), 적립 확인.
// 서버로는 주소 조회만 보냅니다. 비밀번호·복구 문구·서명 키는 이 페이지 밖으로 나가지 않습니다.
(()=>{
const {ethers,IeumPQ:PQ}=window;
const WALLET_STORE='ieum.webwallet.v1',NODE_DIR='/opt/ieum-node';
const $=id=>document.getElementById(id);
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n;};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}};
const PEER=/^12D3KooW[1-9A-HJ-NP-Za-km-z]{44,48}$/;

// 복사 버튼
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText($(b.dataset.copy).textContent.trim());const t=b.textContent;b.textContent='복사했어요';setTimeout(()=>{b.textContent=t;},1200);}catch{}
}));

const params=new URLSearchParams(location.search);
if(PEER.test(params.get('peer')||''))$('peer').value=params.get('peer');
const saved=load(WALLET_STORE,null);
if(saved?.pqAddress)$('addr').value=saved.pqAddress;

// 2. 보상 주소 연결
function linkCommand(link){
  const json=JSON.stringify(link);
  return [
    `sudo mkdir -p ${NODE_DIR}/data/keys`,
    `sudo tee ${NODE_DIR}/data/keys/reward_link.json >/dev/null <<'EOF'`,
    json,
    'EOF',
    `sudo chown -R ieum:ieum ${NODE_DIR}/data/keys && sudo chmod 600 ${NODE_DIR}/data/keys/reward_link.json`,
    'sudo systemctl restart ieum-node',
  ].join('\n');
}
function renderSign(){
  const box=$('sign-box'),msg=$('sign-msg');box.replaceChildren();
  if(!saved?.keystore){box.append(el('p',{},'먼저 ',el('a',{href:'/wallet'},'웹 지갑'),'을 만들어 주세요. 같은 브라우저에서 이 페이지로 돌아오면 연결할 수 있어요.'));return;}
  const pw=el('input',{type:'password',autocomplete:'current-password',placeholder:'웹 지갑 비밀번호'});
  const go=el('button',{type:'button',textContent:'서명해서 연결 파일 만들기'});
  const run=async()=>{
    const peer=$('peer').value.trim();
    if(!PEER.test(peer)){msg.textContent='PeerId를 확인하세요(12D3KooW로 시작).';return;}
    go.disabled=true;
    try{
      const w=await ethers.Wallet.fromEncryptedJson(saved.keystore,pw.value,p=>{msg.textContent=`지갑 여는 중… ${Math.round(p*100)}%`;});
      if(!w.mnemonic?.phrase){msg.textContent='복구 문구가 없는 예전 지갑이라 연결할 수 없어요. 웹 지갑에서 새 지갑으로 옮겨 주세요.';return;}
      const link=PQ.nodeRewardLink(PQ.pqAccountFromMnemonic(w.mnemonic.phrase),peer);
      $('link-cmd').textContent=linkCommand(link);$('link-out').hidden=false;
      $('addr').value=link.rewardAddress;
      msg.textContent=`보상 주소 ${link.rewardAddress.slice(0,12)}…로 서명했어요. 아래 명령을 노드 컴퓨터에서 실행하세요.`;
      check();
    }catch(e){msg.textContent=/password|invalid/i.test(String(e?.message))?'비밀번호가 맞지 않아요.':`만들지 못했어요: ${e?.message||e}`;}
    finally{go.disabled=false;pw.value='';}
  };
  go.onclick=run;pw.onkeydown=e=>{if(e.key==='Enter')run();};
  box.append(el('p',{className:'muted'},'웹 지갑 ',el('code',{},(saved.pqAddress||'').slice(0,14)+'…'),' 으로 보상을 받아요.'),el('div',{className:'row gap'},pw,go));
}

// 3. 적립 확인
async function check(){
  const out=$('accrual'),address=$('addr').value.trim().toLowerCase();
  if(!/^ieum1[0-9a-z]{59}$|^0x[0-9a-f]{40}$/.test(address)){out.textContent='ieum1… 주소를 넣어 주세요.';return;}
  out.textContent='확인 중…';
  try{
    const res=await fetch(`/api/rewards/accrual?address=${encodeURIComponent(address)}`);const d=await res.json();
    if(!res.ok||!d.accrual)throw new Error(d.error||'조회 실패');
    const a=d.accrual,pct=Math.max(0,Math.min(100,Number(a.percent)||0));
    out.replaceChildren(
      el('div',{className:'nd-bar',title:`${pct}%`},el('i',{style:`width:${pct}%`})),
      el('p',{},`잠긴 적립 ${a.locked} IEUM · 담보 인정 ${a.bond} / ${a.required} IEUM · 오늘 ${a.todayUsed} / ${a.dailyCap} IEUM`),
      el('p',{className:'muted'},a.bonded?'담보를 채웠어요. 노드가 공개 노드로 판정되면 일반 보상을 받아요.':`남은 담보 ${a.remaining} IEUM · 하루 상한으로 최소 ${a.minimumDays}일`),
    );
  }catch(e){out.textContent=`조회하지 못했어요: ${e.message}`;}
}
$('check').onclick=check;$('addr').onkeydown=e=>{if(e.key==='Enter')check();};
if($('addr').value)check();

// 첫 외부 노드 이벤트 현황
fetch('/api/node-event').then(r=>r.ok?r.json():null).then(d=>{
  if(!d?.enabled)return;
  $('ev-node').hidden=false;
  $('ev-node-text').textContent=`외부 노드로 ${d.requiredDays}일 동안 적립을 받은 보상 주소 선착순 ${d.cap}곳에 ${d.amount} IEUM을 보내 드려요. 지금 ${d.paid}곳 지급, ${d.remaining}곳 남았어요.`;
}).catch(()=>{});

renderSign();
})();
