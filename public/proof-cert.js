// 파일 공증 증명서(1.0.0.58): /proof/cert?hash=0x…&batch=… 묶음 공증과 지갑으로 직접 한 공증을 모두 보여 줍니다.
const $=id=>document.getElementById(id),say=(id,t)=>{$(id).textContent=t;};
const params=new URLSearchParams(location.search),hash=String(params.get('hash')||'').toLowerCase(),batchId=params.get('batch')||'';
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR'):'-';
const short=a=>a?`${a.slice(0,10)}…${a.slice(-6)}`:'-';
const api=async path=>{const r=await fetch(path);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'요청에 실패했어요.');return d;};
const {keccak256,concat}=window.ethers||{};

function verifyPath(leaf,path,root){if(!keccak256)return null;let node=leaf;for(const sib of path||[]){const [a,b]=node<sib?[node,sib]:[sib,node];node=keccak256(concat([a,b]));}return node===root;}

async function load(){
  if(!/^0x[0-9a-f]{64}$/.test(hash))return say('msg','파일 해시가 올바르지 않습니다.');
  const [batchRes,directRes]=await Promise.all([api(`/api/proof/v1/verify/${hash}`).catch(()=>({records:[]})),api(`/api/proof/hash/${hash}`).catch(()=>({items:[]}))]);
  const rec=(batchRes.records||[]).find(r=>!batchId||r.batch===batchId)||(batchRes.records||[])[0];
  let item=null,root=hash,path=[],account=null,batchText='단일 파일';
  if(rec?.uid){item=(await api(`/api/proof/uid/${rec.uid}`).catch(()=>({}))).item;root=rec.root;path=rec.path||[];account=rec.account;batchText=rec.count>1?`${rec.count}개 파일 묶음`:'단일 파일';}
  else if(directRes.items?.length){item=directRes.items[0];}
  if(!item)return say('msg','아직 아무도 공증하지 않은 파일이에요.');
  const pathOk=path.length?verifyPath(hash,path,root):true,rootOk=String(item.dataHash).toLowerCase()===root.toLowerCase();
  const ok=item.valid&&rootOk&&pathOk!==false;
  $('certificate').hidden=false;$('msg').hidden=true;
  const st=$('state');st.textContent=item.revokedAt?'철회됨':ok?'확인됨':'확인 불가';st.className=`badge ${ok?'ok':'bad'}`;
  say('c-hash',hash);say('c-time',when(item.time));say('c-account',account||'-');
  $('c-attester').textContent=item.issuer?`${item.issuer} · ${short(item.attester)}`:short(item.attester);
  say('c-uid',item.uid);const tx=rec?.txHash||null;const a=$('c-tx');if(tx){a.textContent=tx;a.href=`/tx/${tx}`;}else{a.textContent='-';a.removeAttribute('href');}
  say('c-block',rec?.blockNumber!=null?rec.blockNumber.toLocaleString('ko-KR'):'-');say('c-batch',batchText);
  say('c-contract',batchRes.contract||'-');say('c-root',root);
  $('c-path').replaceChildren(...path.map(p=>Object.assign(document.createElement('li'),{textContent:p})));
  $('cert-qr').src=`/api/proof/v1/qr?hash=${hash}${rec?.batch?`&batch=${rec.batch}`:''}`;
  if(ok&&!item.revokedAt)showBadge();
}
// 배지(1.0.0.71): 철회되지 않고 확인된 증명서에서만 붙이는 코드를 보여 줍니다.
function showBadge(){
  const img=`${location.origin}/badge/${hash}.svg`,link=`${location.origin}/proof/cert?hash=${hash}&utm_source=badge`;
  $('badge-img').src=img;$('badge-link').href=link;
  $('badge-md').value=`[![IEUM notarized](${img})](${link})`;
  $('badge-html').value=`<a href="${link}"><img src="${img}" alt="IEUM notarized" height="20"></a>`;
  for(const k of ['md','html'])$(`badge-copy-${k}`).onclick=()=>navigator.clipboard?.writeText($(`badge-${k}`).value).then(()=>say('verify-msg','배지 코드를 복사했어요.'),()=>$(`badge-${k}`).select());
  $('badge-box').hidden=false;
}
$('print').onclick=()=>window.print();
$('copy').onclick=()=>navigator.clipboard?.writeText(location.href).then(()=>say('verify-msg','링크를 복사했어요.'),()=>say('verify-msg',location.href));
async function checkFile(f){
  if(!f)return;if(f.size>200*1024*1024)return say('verify-msg','파일이 너무 커요. (최대 200MB)');
  say('verify-msg','지문을 계산하는 중…');
  const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
  const h='0x'+[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
  say('verify-msg',h===hash?'✔ 일치해요. 이 증명서의 파일이 맞아요.':'✖ 다른 파일이에요. 1바이트만 달라도 지문이 바뀌어요.');
}
$('verify-pick').onclick=()=>$('verify-file').click();$('verify-file').onchange=e=>checkFile(e.target.files[0]);
const drop=$('verify-drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('over');};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');checkFile(e.dataTransfer.files[0]);};
load().catch(e=>say('msg',e.message));
