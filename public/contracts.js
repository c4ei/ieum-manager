// 계약·서명(1.0.0.78, 서명란 1.0.0.79): 계약 만들기(지문·상대 메일), 내 서명, 다시 보내기·취소, 증명서 링크.
import {$,say,el,when,short,sha256File,api,loginUrl} from './contract-common.js?v=10079';
import {signPad} from './sign-pad.js?v=10079';
let docHash='',docName='';
const STATUS={open:'서명 받는 중',completed:'모두 서명 완료',cancelled:'취소됨'};
function signerRow(){
  const box=el('div',{className:'row gap wrap ct-signer'},
    el('input',{className:'ct-sname',maxLength:60,placeholder:'상대방 이름'}),el('input',{className:'ct-semail',type:'email',maxLength:254,placeholder:'상대방 이메일'}),
    el('button',{type:'button',className:'ghost small',textContent:'빼기',onclick:()=>{if(document.querySelectorAll('.ct-signer').length>1)box.remove();}}));
  $('ct-signers').append(box);
}
async function usage(){
  try{const d=await api('/api/proof/account');const u=d.usage;
    say('ct-usage',`이번 달 공증 한도 ${u.used}/${u.quota}건 사용 · 계약 1건에 20건이 들어요${u.plan==='free'?' · 무료 요금제는 한 달 계약 1건':''}. `);
    $('ct-usage').append(el('a',{href:'/proof/api',textContent:'요금제 보기'}));return true;}
  catch(e){if(e.status===401){$('ct-login').hidden=false;$('ct-login-link').href=loginUrl();return false;}throw e;}
}
$('ct-file').onchange=async()=>{
  const f=$('ct-file').files[0];docHash='';docName='';if(!f)return say('ct-hash','');
  say('ct-hash','지문을 만드는 중…');
  try{docHash=await sha256File(f);docName=f.name;say('ct-hash',`지문 ${docHash}`);}catch(e){say('ct-hash',e.message);}
};
$('ct-add').onclick=()=>{if(document.querySelectorAll('.ct-signer').length<5)signerRow();};
$('ct-go').onclick=async()=>{
  say('ct-msg','');
  const signers=[...document.querySelectorAll('.ct-signer')].map(r=>({name:r.querySelector('.ct-sname').value.trim(),email:r.querySelector('.ct-semail').value.trim()})).filter(s=>s.name||s.email);
  if(!docHash)return say('ct-msg','계약서 파일을 골라 주세요.');
  $('ct-go').disabled=true;
  try{
    await api('/api/proof/account/contracts',{method:'POST',body:JSON.stringify({title:$('ct-title').value,docName,docHash,creatorName:$('ct-me').value,signers})});
    window.ieumFunnel?.('order');say('ct-msg','서명 요청 메일을 보냈어요. 아래 "내 계약"에서 내 서명도 해 주세요.');
    $('ct-title').value='';$('ct-file').value='';docHash='';say('ct-hash','');$('ct-signers').replaceChildren();signerRow();await usage();await load();
  }catch(e){say('ct-msg',e.message);}finally{$('ct-go').disabled=false;}
};
// 만든 사람의 서명: 같은 파일을 다시 골라 지문이 맞는지 보고, 서명란(손글씨·도장)에 서명한 뒤 동의.
function mySignForm(c,me){
  const file=el('input',{type:'file'}),check=el('p',{className:'sg-check'}),agree=el('input',{type:'checkbox'}),msg=el('p',{className:'sg-why'});
  const name=el('input',{maxLength:60,value:me?.name||''}),padBox=el('div');
  let h='',pad=null;const btn=el('button',{type:'button',className:'sg-btn',textContent:'동의하고 서명합니다',disabled:true});
  const ready=()=>{const ok=h===c.docHash&&pad?.ready()&&agree.checked;btn.disabled=!ok;
    msg.textContent=h!==c.docHash?'계약서 파일을 다시 골라 주세요.':!pad?.ready()?'서명란에 서명하거나 도장을 찍어 주세요.':!agree.checked?'동의에 표시해 주세요.':'';};
  pad=signPad(padBox,{nameOf:()=>name.value,onChange:()=>ready()});
  file.onchange=async()=>{h='';ready();const f=file.files[0];if(!f)return;check.className='sg-check';check.textContent='확인 중…';
    try{h=await sha256File(f);const ok=h===c.docHash;check.className=`sg-check ${ok?'ok':'bad'}`;check.textContent=ok?'✓ 같은 파일이에요.':'✕ 계약서와 다른 파일이에요.';}catch(e){check.textContent=e.message;}ready();};
  agree.onchange=ready;name.oninput=()=>{pad.refresh();ready();};
  btn.onclick=async()=>{const sig=pad.value();if(!sig)return ready();btn.disabled=true;
    try{const r=await api(`/api/proof/account/contracts/${c.id}/sign`,{method:'POST',body:JSON.stringify({docHash:h,agree:true,name:name.value,...sig})});msg.textContent=r.completed?'모두 서명했어요. 이음체인에 기록하는 중이에요.':'서명했어요.';await load();}
    catch(e){msg.textContent=e.message;btn.disabled=false;}};
  const sheet=el('div',{className:'sg-paper ct-mysign'},
    el('label',{className:'sg-drop'},file,el('b',{},'계약서 파일 다시 고르기'),el('small',{},'파일은 이 기기 안에서만 확인해요.')),check,
    el('p',{className:'sg-oath'},'본인은 위 계약서의 내용에 동의하여 아래와 같이 서명합니다.'),
    el('div',{className:'sg-signline'},el('label',{},'서명자 성명',name)),padBox,
    el('label',{className:'sg-agree'},agree,el('span',{},'이 서명(이름·시각·서명 그림)이 기록되고 이음체인에 남는 것에 동의합니다.')),btn,msg);
  const box=el('details',{className:'ct-sign'},el('summary',{},'내 서명하기'),sheet);box.ontoggle=()=>{if(box.open)pad.fit();};return box;
}
async function load(){
  const d=await api('/api/proof/account/contracts');$('ct-mine').hidden=false;
  $('ct-list').replaceChildren(...(d.contracts.length?d.contracts.map(c=>{
    const me=c.signers.find(s=>s.creator),msg=el('span',{className:'muted'});
    const act=async(path,ok)=>{try{const r=await api(`/api/proof/account/contracts/${c.id}/${path}`,{method:'POST',body:'{}'});msg.textContent=ok(r);await load();}catch(e){msg.textContent=e.message;}};
    return el('li',{className:'ct-item'},el('b',{},c.title),' ',el('span',{className:`badge ${c.status}`},STATUS[c.status]||c.status),
      el('span',{className:'muted ct-meta'},`${c.docName||'파일'} · 지문 ${short(c.docHash)} · ${when(c.createdAt)}`),
      el('ul',{className:'plain'},...c.signers.map(s=>el('li',{},`${s.creator?'나 · ':''}${s.name} ${s.email?`(${s.email})`:''} — `,s.signedAt?`서명 ${when(s.signedAt)}`:'서명 전'))),
      c.status==='open'&&me&&!me.signedAt?mySignForm(c,me):null,
      el('div',{className:'row gap wrap'},
        c.status==='completed'?el('a',{className:'primary small',href:`/contract/${c.publicId}`},'증명서 보기'):null,
        c.status==='open'?el('button',{type:'button',className:'ghost small',textContent:'서명 안 한 분께 다시 보내기',onclick:()=>act('remind',r=>r.sent?`${r.sent}명에게 다시 보냈어요.`:'방금 보냈어요. 1시간 뒤에 다시 보낼 수 있어요.')}):null,
        c.status==='open'?el('button',{type:'button',className:'ghost small',textContent:'계약 취소',onclick:()=>{if(confirm('이 계약을 취소할까요? 쓴 한도 18건은 돌려드려요.'))act('cancel',()=>'취소했어요.');}}):null,msg));
  }):[el('li',{className:'muted'},'아직 만든 계약이 없어요.')]));
}
signerRow();
usage().then(ok=>{if(ok){$('ct-new').hidden=false;return load();}}).catch(e=>say('ct-msg',e.message));
