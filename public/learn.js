const $=id=>document.getElementById(id);
const say=(id,t)=>{$(id).textContent=t;};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const store={get(){try{return localStorage.getItem('ieum.learn.address')||'';}catch{return '';}},set(v){try{localStorage.setItem('ieum.learn.address',v);}catch{}}};

function render(data){
  $('level').replaceChildren(el('span','',data.level),` · ${data.completed}/${data.total}`); // 레벨 이름만 따로 두면 번역 사전이 바꿀 수 있어요.
  $('bar').style.width=`${Math.round(data.completed/data.total*100)}%`;
  say('summary',data.next?`다음 퀘스트: ${data.next.title}`:'모든 퀘스트를 끝냈어요. 이제 직접 만들어 볼 차례예요.');
  const box=$('quests');box.replaceChildren();let stage='';
  for(const q of data.quests){
    if(q.stage!==stage){stage=q.stage;box.append(el('p','stage',stage));}
    const row=el('div',`quest${q.done?' done':''}${data.next?.id===q.id?' next':''}`);
    const body=el('div','body');body.append(el('h3','',q.title),el('p','',q.learn));
    const link=el('a','',q.done?'다시 보기':q.action);link.href=q.href;
    row.append(el('span','mark',q.done?'✓':''),body,link);box.append(row);
  }
}

async function check(){
  const address=$('address').value.trim();
  if(!/^0x[0-9a-fA-F]{40}$/.test(address)&&!/^ieum1[02-9ac-hj-np-z]{59}$/i.test(address))return say('msg','0x 또는 ieum1로 시작하는 지갑 주소를 넣어 주세요.');
  say('msg','확인 중…');
  try{
    const r=await fetch(`/api/learn/progress?address=${address}`);const data=await r.json();
    if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);
    store.set(address);render(data);say('msg',data.primaryName?`${data.primaryName} 님의 진행도예요.`:'체인 기록으로 진행도를 계산했어요.');
  }catch(e){say('msg',`불러오지 못했어요: ${e.message}`);}
}

async function connect(){
  if(!window.ethereum)return say('msg','브라우저 지갑이 없어요. 주소를 직접 넣어도 돼요.');
  try{const [a]=await window.ethereum.request({method:'eth_requestAccounts'});$('address').value=a;await check();}
  catch(e){say('msg',e?.message||'취소됐어요.');}
}

function simulate(){
  const a=Math.max(0,Number($('s-amount').value)||0),r=Math.min(100,Math.max(0,Number($('s-rate').value)||0))/100,y=Math.min(30,Math.max(1,Math.floor(Number($('s-years').value)||1)));
  const held=a*(1+r)**y;say('s-held',held.toLocaleString('ko-KR',{maximumFractionDigits:2}));
  const rows=$('s-rows');rows.replaceChildren();
  for(const p of [-80,-50,0,50,100]){
    const ratio=(1+r)**y*(1+p/100),tr=el('tr');
    const bar=el('div','bar');bar.style.width=`${Math.min(100,ratio*40)}%`;
    const td=el('td');td.append(bar);
    tr.append(el('td','',`${p>0?'+':''}${p}%`),el('td',ratio>=1?'up':'down',`${ratio.toFixed(2)}배`),td);rows.append(tr);
  }
}

$('check').onclick=check;$('connect').onclick=connect;
$('address').addEventListener('keydown',e=>{if(e.key==='Enter')check();});
for(const id of ['s-amount','s-rate','s-years'])$(id).addEventListener('input',simulate);
simulate();
const saved=store.get();if(saved){$('address').value=saved;check();}
