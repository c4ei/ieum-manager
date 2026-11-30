const $=id=>document.getElementById(id);let current=null;
const api=async path=>{const res=await fetch(path,{credentials:'same-origin'});const body=await res.json().catch(()=>({}));if(!res.ok)throw new Error(body.error||'요청에 실패했어요.');return body;};
const short=a=>a?`${a.slice(0,8)}…${a.slice(-6)}`:'-';
const say=(text)=>{$('message').textContent=text;};
async function lookup(){const name=$('name').value.trim();if(!name)return say('이름을 입력하세요.');say('조회 중…');
  try{const info=await api(`/api/names/lookup?name=${encodeURIComponent(name)}`);if(info.enabled===false){$('disabled').hidden=false;return say('');}
    if(!info.valid){$('result').hidden=true;return say('3~32자 소문자·숫자·하이픈만 쓸 수 있고, 하이픈으로 시작하거나 끝날 수 없어요.');}
    current=info;$('result').hidden=false;$('full').textContent=info.fullName;
    $('state').textContent=info.available?'등록 가능':info.active?'사용 중':'만료(유예기간·예약)';
    $('addr').textContent=short(info.address);$('addr').title=info.address||'';
    $('expires').textContent=info.expiresAt?new Date(info.expiresAt).toLocaleDateString('ko-KR'):'-';
    $('price').textContent=`${info.yearlyPrice} IEUM`;$('register').hidden=!info.available;say('');if(info.available)await prepare();
  }catch(error){say(error.message);}}
async function prepare(){if(!current)return;const years=$('years').value;const owner=window.ethereum?.selectedAddress||'';
  const body=await api(`/api/names/register-tx?name=${encodeURIComponent(current.name)}&years=${years}${owner?`&owner=${owner}`:''}`);
  $('raw').textContent=`체인 ID: ${body.chainId}\n받는 주소(계약): ${body.tx.to}\n보낼 금액(wei, 16진수): ${body.tx.value}\n데이터: ${body.tx.data}`;return body;}
async function register(){if(!window.ethereum)return say('브라우저 지갑(MetaMask 등)이 없어요. 아래 거래 내용으로 직접 보낼 수 있어요.');
  try{const [from]=await window.ethereum.request({method:'eth_requestAccounts'});const chainId=await window.ethereum.request({method:'eth_chainId'});
    if(Number(chainId)!==21004)return say('지갑 네트워크를 이음체인(체인 ID 21004)으로 바꿔 주세요.');
    const body=await prepare();say('지갑에서 거래를 확인해 주세요…');
    const hash=await window.ethereum.request({method:'eth_sendTransaction',params:[{from,...body.tx}]});
    say(`등록 거래를 보냈어요: ${hash}. 블록에 들어가면 조회 결과가 바뀌어요.`);
  }catch(error){say(error?.message||'지갑 거래가 취소됐어요.');}}
async function reverse(){const address=$('reverse').value.trim();$('reverse-out').textContent='찾는 중…';
  try{const body=await api(`/api/names/reverse?address=${encodeURIComponent(address)}`);$('reverse-out').textContent=body.enabled===false?'이름 서비스가 아직 준비되지 않았어요.':body.name||'대표 이름이 없어요.';}catch(error){$('reverse-out').textContent=error.message;}}
$('lookup').onclick=lookup;$('name').onkeydown=e=>{if(e.key==='Enter')lookup();};$('years').onchange=()=>prepare().catch(e=>say(e.message));$('wallet').onclick=register;$('reverse-go').onclick=reverse;
const initial=new URLSearchParams(location.search).get('name');if(initial){$('name').value=initial;lookup();}
