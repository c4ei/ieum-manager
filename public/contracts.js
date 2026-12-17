// 계약·서명(1.0.0.78, 서명란 1.0.0.79, 메일 첨부 1.0.0.80, 서명 위치 1.0.0.82): 계약 만들기(지문·상대 메일), 내 서명, 다시 보내기·취소, 증명서 링크.
import {$,say,el,when,short,sha256File,api,loginUrl} from './contract-common.js?v=10082';
import {signPad} from './sign-pad.js?v=10082';
import {openDoc,docKind} from './doc-view.js?v=10082';
import {fieldEditor} from './field-editor.js?v=10082';
let editor=null,pendingFields=null;
// 서명 위치 편집기에 보일 사람: 0=나, 1..=상대방 줄 순서(빈 줄은 건너뛴 순서와 같게 맞춘다).
function people(){
  const rows=[...document.querySelectorAll('.ct-signer')].map(r=>({name:r.querySelector('.ct-sname').value.trim(),email:r.querySelector('.ct-semail').value.trim()})).filter(x=>x.name||x.email);
  return [{idx:0,name:$('ct-me').value.trim()||'나'},...rows.map((x,i)=>({idx:i+1,name:x.name||`상대방 ${i+1}`}))];
}
const syncPeople=()=>editor?.setSigners(people());
let docHash='',docName='',docFile=null;
const MAX_ATTACH=10*1024*1024;
// 메일 첨부용: 파일을 base64로 읽는다(서버는 지문을 다시 확인하고 메일로만 보낸다).
const base64Of=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(new Error('파일을 읽지 못했어요.'));r.readAsDataURL(f);});
const attachmentOf=async f=>f&&f.size<=MAX_ATTACH?{name:f.name,data:await base64Of(f)}:null;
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
  const f=$('ct-file').files[0];docHash='';docName='';docFile=null;if(!f)return say('ct-hash','');
  say('ct-hash','지문을 만드는 중…');
  editor=null;$('ct-place').hidden=true;$('ct-editor').replaceChildren();
  if(docKind(f))openDoc(f).then(doc=>{if(!doc||docFile!==f)return;$('ct-place').hidden=false;editor=fieldEditor($('ct-editor'),{doc,signers:people()});
    if(pendingFields){editor.setFields(pendingFields);pendingFields=null;}})
    .catch(()=>{$('ct-place').hidden=true;});
  try{docHash=await sha256File(f);docName=f.name;docFile=f;say('ct-hash',`지문 ${docHash}${f.size>MAX_ATTACH?' · 10MB보다 커서 메일에 첨부할 수 없어요. 파일은 따로 보내 주세요.':''}`);}catch(e){say('ct-hash',e.message);}
};
$('ct-add').onclick=()=>{if(document.querySelectorAll('.ct-signer').length<5)signerRow();syncPeople();};
$('ct-new').addEventListener('input',e=>{if(e.target.matches('.ct-sname,.ct-semail,#ct-me'))syncPeople();});
$('ct-new').addEventListener('click',e=>{if(e.target.matches('.ct-signer button'))setTimeout(syncPeople);});
$('ct-go').onclick=async()=>{
  say('ct-msg','');
  const signers=[...document.querySelectorAll('.ct-signer')].map(r=>({name:r.querySelector('.ct-sname').value.trim(),email:r.querySelector('.ct-semail').value.trim()})).filter(s=>s.name||s.email);
  if(!docHash)return say('ct-msg','계약서 파일을 골라 주세요.');
  $('ct-go').disabled=true;
  try{
    const attachment=$('ct-attach').checked?await attachmentOf(docFile):null;
    await api('/api/proof/account/contracts',{method:'POST',body:JSON.stringify({title:$('ct-title').value,docName,docHash,creatorName:$('ct-me').value,signers,attachment,fields:editor?.fields()||[]})});
    window.ieumFunnel?.('order');say('ct-msg',`서명 요청 메일을 보냈어요${attachment?'(계약서 파일 첨부)':''}. 아래 "내 계약"에서 내 서명도 해 주세요.`);
    $('ct-title').value='';$('ct-file').value='';docHash='';docFile=null;editor=null;$('ct-place').hidden=true;$('ct-editor').replaceChildren();say('ct-hash','');$('ct-signers').replaceChildren();signerRow();await usage();await load();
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
    const act=async(path,ok,body={})=>{try{const r=await api(`/api/proof/account/contracts/${c.id}/${path}`,{method:'POST',body:JSON.stringify(body)});msg.textContent=ok(r);await load();}catch(e){msg.textContent=e.message;}};
    const sent=r=>r.sent?`${r.sent}명에게 다시 보냈어요.`:'방금 보냈어요. 1시간 뒤에 다시 보낼 수 있어요.';
    // 파일을 첨부해 다시 보내기: 고른 파일이 계약서와 같아야 보낸다.
    const pick=el('input',{type:'file',hidden:true,onchange:async()=>{const f=pick.files[0];pick.value='';if(!f)return;msg.textContent='확인 중…';
      try{if(await sha256File(f)!==c.docHash)return msg.textContent='계약서와 다른 파일이에요.';const a=await attachmentOf(f);if(!a)return msg.textContent='10MB보다 커서 첨부할 수 없어요.';await act('remind',sent,{attachment:a});}catch(e){msg.textContent=e.message;}}});
    return el('li',{className:'ct-item'},el('b',{},c.title),' ',el('span',{className:`badge ${c.status}`},STATUS[c.status]||c.status),
      el('span',{className:'muted ct-meta'},`${c.docName||'파일'} · 지문 ${short(c.docHash)} · ${when(c.createdAt)}`),
      el('ul',{className:'plain'},...c.signers.map(s=>el('li',{},`${s.creator?'나 · ':''}${s.name} ${s.email?`(${s.email})`:''} — `,s.signedAt?`서명 ${when(s.signedAt)}`:'서명 전'))),
      c.status==='open'&&me&&!me.signedAt?mySignForm(c,me):null,
      el('div',{className:'row gap wrap'},
        c.status==='completed'?el('a',{className:'primary small',href:`/contract/${c.publicId}`},'증명서 보기'):null,
        c.status==='open'?el('button',{type:'button',className:'ghost small',textContent:'서명 안 한 분께 다시 보내기',onclick:()=>act('remind',sent)}):null,
        c.status==='open'?el('button',{type:'button',className:'ghost small',textContent:'계약서 첨부해서 다시 보내기',onclick:()=>pick.click()}):null,c.status==='open'?pick:null,
        c.status==='open'?el('button',{type:'button',className:'ghost small',textContent:'계약 취소',onclick:()=>{if(confirm('이 계약을 취소할까요? 쓴 한도 18건은 돌려드려요.'))act('cancel',()=>'취소했어요.');}}):null,msg));
  }):[el('li',{className:'muted'},'아직 만든 계약이 없어요.')]));
}
signerRow();
// 계약서 서식에서 넘어온 초안(같은 탭 sessionStorage): 파일·제목·이름·서명 칸을 채워 둔다.
function takeDraft(){
  let d=null;try{d=JSON.parse(sessionStorage.getItem('ieum-contract-draft')||'null');sessionStorage.removeItem('ieum-contract-draft');}catch{}
  if(!d?.b64||Date.now()-Number(d.at||0)>3_600_000)return;
  const bytes=Uint8Array.from(atob(d.b64),c=>c.charCodeAt(0)),file=new File([bytes],d.docName||'contract.pdf',{type:'application/pdf'});
  $('ct-title').value=d.title||'';$('ct-me').value=d.me||'';
  const rows=document.querySelectorAll('.ct-signer');(d.others||[]).forEach((o,i)=>{if(i>=rows.length&&i<5)signerRow();const r=document.querySelectorAll('.ct-signer')[i];if(r)r.querySelector('.ct-sname').value=o.name||'';});
  pendingFields=Array.isArray(d.fields)?d.fields:null;
  const dt=new DataTransfer();dt.items.add(file);$('ct-file').files=dt.files;$('ct-file').dispatchEvent(new Event('change'));
  say('ct-msg','서식에서 만든 계약서를 불러왔어요. 상대방 이메일을 적고 "서명 요청 보내기"를 누르세요. 서명 칸은 이미 놓여 있어요.');
  setTimeout(()=>document.querySelector('.ct-semail')?.focus(),300);
}
usage().then(ok=>{if(ok){$('ct-new').hidden=false;takeDraft();return load();}}).catch(e=>say('ct-msg',e.message));
