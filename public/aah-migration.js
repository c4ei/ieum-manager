const $=s=>document.querySelector(s);
const form=$('#aah-form'),amountEl=$('#aah-amount'),signBox=$('#aah-sign'),msgEl=$('#aah-message'),result=$('#aah-result');
const fmt=wei=>{const v=BigInt(wei||0),i=v/10n**18n,f=(v%10n**18n).toString().padStart(18,'0').replace(/0+$/,'').slice(0,6);return `${i.toLocaleString('ko-KR')}${f?'.'+f:''}`;};
const getJson=async(url,opt)=>{const r=await fetch(url,opt);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'요청 실패');return d;};
const esc=v=>{const n=document.createElement('span');n.textContent=String(v??'');return n.innerHTML;};
let message='';

async function summary(){
  const d=await getJson('/api/aah-migration'),box=$('#aah-summary');
  if(!d.ready){box.innerHTML='<h2>이관 현황</h2><p>스냅샷 준비 중입니다. 높이와 청구 기간은 공지 후 여기에 표시됩니다.</p>';form.querySelectorAll('button').forEach(b=>b.disabled=true);return;}
  box.innerHTML=`<h2>이관 현황</h2><p>스냅샷: AAH(chainId ${d.chainId}) 높이 <b>${d.height.toLocaleString('ko-KR')}</b>${d.takenAt?` · ${esc(d.takenAt)}`:''}${d.deadline?` · 청구 마감 <b>${esc(d.deadline)}</b>`:''}${d.closed?' · <b>마감됨</b>':''}</p>
<p>청구 대상 ${d.eligible.holders}개 주소 · ${fmt(d.eligible.totalWei)} AAH → 청구 ${d.claims.count}건(${fmt(d.claims.totalWei)} IEUM) · 지급 완료 ${d.claims.paid}건(${fmt(d.claims.paidWei)} IEUM)</p>`;
}

async function check(){
  const {aahAddress,ieumAddress}=Object.fromEntries(new FormData(form));
  if(!/^0x[0-9a-fA-F]{40}$/.test(aahAddress.trim()))throw new Error('AAH 주소(0x…)를 확인하세요.');
  const d=await getJson(`/api/aah-migration/${aahAddress.trim()}`);
  signBox.hidden=true;
  if(d.excluded){amountEl.textContent=`청구 대상이 아닌 주소입니다(${d.excluded}).`;return;}
  if(BigInt(d.amountWei)===0n){amountEl.textContent='스냅샷에 잔액이 없는 주소입니다.';return;}
  amountEl.innerHTML=`받을 양: <b>${fmt(d.amountWei)} IEUM</b>`+(d.claim?` · 청구됨 → ${esc(d.claim.ieumAddress)}${d.claim.paidTx?` · 지급 완료 <a href="/tx/${esc(d.claim.paidTx)}">${esc(d.claim.paidTx.slice(0,12))}…</a>`:' · 지급 대기'}`:'');
  if(d.claim?.paidTx)return;
  if(!/^ieum1[02-9ac-hj-np-z]{59}$/.test(ieumAddress.trim()))throw new Error('받을 이음 주소(ieum1…)를 입력하세요.');
  message=(await getJson(`/api/aah-migration/message?aah=${encodeURIComponent(aahAddress.trim())}&ieum=${encodeURIComponent(ieumAddress.trim())}`)).message;
  msgEl.textContent=message;signBox.hidden=false;
}

async function submit(signature){
  const {aahAddress,ieumAddress}=Object.fromEntries(new FormData(form));
  const d=await getJson('/api/aah-migration/claim',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({aahAddress:aahAddress.trim(),ieumAddress:ieumAddress.trim(),signature:signature.trim()})});
  result.textContent=`청구 완료: ${fmt(d.claim.amountWei)} IEUM → ${d.claim.ieumAddress}. 지급되면 이 페이지에서 거래 해시를 확인할 수 있어요.`;
  await summary();await check();
}

const run=fn=>async e=>{e?.preventDefault?.();result.textContent='';try{await fn();}catch(err){result.textContent=err.message||String(err);}};
$('#aah-check').addEventListener('click',run(check));
$('#aah-connect').addEventListener('click',run(async()=>{
  if(!window.ethereum)throw new Error('브라우저 지갑(MetaMask 등)이 없습니다. 주소를 직접 입력하고 아래 "서명 붙여넣기"를 쓰세요.');
  const [a]=await window.ethereum.request({method:'eth_requestAccounts'});form.aahAddress.value=a;await check();
}));
$('#aah-sign-wallet').addEventListener('click',run(async()=>{
  if(!window.ethereum)throw new Error('브라우저 지갑이 없습니다. "서명 붙여넣기"를 쓰세요.');
  const from=form.aahAddress.value.trim(),hex='0x'+[...new TextEncoder().encode(message)].map(b=>b.toString(16).padStart(2,'0')).join('');
  await submit(await window.ethereum.request({method:'personal_sign',params:[hex,from]}));
}));
$('#aah-paste').addEventListener('submit',run(async()=>submit(new FormData($('#aah-paste')).get('signature'))));
summary().catch(e=>{$('#aah-summary').textContent=e.message;});
