const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const valid=v=>/^0x[0-9a-fA-F]{40}$/.test(v)||/^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$/.test(v),statusName={sent:'처리 중',confirmed:'적립 완료',uncertain:'확인 필요',paying:'처리 중'};
async function api(path,options={}){const r=await fetch(path,{credentials:'same-origin',...options,headers:{'content-type':'application/json'}});const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||`HTTP ${r.status}`);e.status=r.status;throw e;}return d;}
// AAH 로그인은 새 창에서 하고, 이 창으로 돌아오면 자동으로 다시 확인한다.
let needLogin=false;
function loginHint(target,message){needLogin=true;const p=document.createElement('p');p.className='muted';const a=document.createElement('a');a.href=`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`;a.target='_blank';a.rel='noopener';a.textContent='AAH 로그인 (새 창)';p.append(`${message} `,a,' 로그인한 뒤 이 창으로 돌아오면 자동으로 다시 확인해요.');$(target).replaceChildren(p);}
const remember=v=>{try{localStorage.setItem('ieum-checkin-address',v);}catch{}};
try{$('address').value=localStorage.getItem('ieum-checkin-address')||localStorage.getItem('ieum.learn.address')||'';}catch{}
async function showStatus(){const address=$('address').value.trim();if(!valid(address)){$('message').textContent='0x(42자리) 또는 ieum1로 시작하는 주소를 넣어 주세요.';return;}remember(address);
  const d=await api(`/api/rewards/accrual?address=${address}`);$('amount').textContent=d.checkin.amount;$('web-cap').textContent=d.checkin.webDailyCap;if(d.checkin.streakBonus&&$('streak-bonus'))$('streak-bonus').textContent=d.checkin.streakBonus;$('checkin').disabled=!d.checkin.enabled;$('status').hidden=false;
  if(!d.accrual){$('freeze').textContent='체인 적립 정보를 불러오지 못했어요.';return;}const a=d.accrual;
  const pct=a.percent>0&&a.percent<0.01?'0.01% 미만':`${a.percent}%`;$('bar').style.width=a.percent>0?`max(4px, ${Math.min(a.percent,100)}%)`:'0';$('bond').textContent=`${a.bond} / ${a.required} IEUM (${pct})`;$('remaining').textContent=`${a.remaining} IEUM`;$('today').textContent=`${a.todayUsed} / ${a.dailyCap}`;$('days').textContent=a.bonded?'완료':`${a.minimumDays}일`;
  $('freeze').innerHTML=d.freeze?.frozen?'<span class="frozen">이 주소는 보안 사고로 동결되어 있어요.</span>':a.bonded?'<span class="ok">담보를 모두 채웠어요. 노드를 이 주소로 연결하면 보상을 받아요.</span>':`잠긴 적립 ${esc(a.locked)} IEUM 포함`;}
async function history(){try{const d=await api('/api/rewards/checkin/me');$('history').innerHTML=d.items.length?`<table><tr><th>날짜</th><th>금액</th><th>상태</th><th>주소</th></tr>${d.items.map(i=>`<tr><td>${esc(i.date)}</td><td>${esc(i.amount)}</td><td>${esc(statusName[i.status]||i.status)}</td><td>${esc(i.address.slice(0,10))}…</td></tr>`).join('')}</table>`:'<p class="muted">아직 출석 기록이 없어요.</p>';}catch(e){if(e.status===401)return loginHint('history','출석 기록은 AAH 로그인 후 볼 수 있어요.');$('history').innerHTML=`<p class="muted">${esc(e.message)}</p>`;}}
$('check').onclick=()=>showStatus().catch(e=>$('message').textContent=e.message);
$('checkin').onclick=async()=>{const address=$('address').value.trim();if(!valid(address)){$('message').textContent='0x(42자리) 또는 ieum1로 시작하는 주소를 넣어 주세요.';return;}$('checkin').disabled=true;$('message').textContent='출석 처리 중…';
  try{const d=await api('/api/rewards/checkin',{method:'POST',body:JSON.stringify({address})});remember(address);needLogin=false;$('message').textContent=d.message;setTimeout(()=>{showStatus().catch(()=>{});history();},8000);await history();}catch(e){if(e.status===401)loginHint('message','출석하려면 AAH 로그인이 필요해요.');else $('message').textContent=e.message;}finally{$('checkin').disabled=false;}};
$('login-link').href=`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`;
$('refresh').onclick=history;
window.addEventListener('focus',()=>{if(needLogin){needLogin=false;history();}});
if(valid($('address').value))showStatus().catch(()=>{});history();
