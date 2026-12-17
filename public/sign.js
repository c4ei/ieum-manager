// 계약 서명(1.0.0.79, 서명 자리 미리보기 1.0.0.82): 받은 파일 지문 확인 → 서명란(손글씨·도장) → 동의. 종이 문서처럼 보여 준다.
import {$,say,el,when,sha256File,api} from './contract-common.js?v=10084';
import {signPad} from './sign-pad.js?v=10084';
import {openDoc,docKind} from './doc-view.js?v=10084';
import {previewFields} from './field-editor.js?v=10084';
const token=location.pathname.split('/').pop();let view=null,hash='',pad=null;
const today=()=>new Date().toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric'});
function step(n){document.querySelectorAll('#sg-steps li').forEach(li=>{const s=Number(li.dataset.s);li.className=s<n?'done':s===n?'on':'';});}
function people(v){
  $('sg-signers').replaceChildren(...v.signers.map(s=>el('li',{className:s.signedAt?'signed':''},el('b',{},s.name),s.creator?el('small',{},' 요청한 분'):null,
    el('span',{},s.signedAt?`서명 ${when(s.signedAt)}`:'서명 전'))));
}
function finished(v){
  $('sg-form').hidden=true;$('sg-done').hidden=false;step(3);
  $('sg-done-sig').replaceChildren(...(v.me.signature?[el('img',{src:v.me.signature,alt:'내 서명'})]:[]));
  if(v.status==='cancelled'){say('sg-done-title','취소된 계약이에요');say('sg-done-text','요청한 분이 이 계약을 취소했어요.');$('sg-done').classList.add('off');return;}
  say('sg-done-title',v.status==='completed'?'모든 서명이 완료되었습니다':'서명이 완료되었습니다');
  say('sg-done-text',v.status==='completed'?'서명 기록을 이음체인에 남기고 있어요. 증명서 링크를 메일로도 보내 드려요.':
    `${when(v.me.signedAt)}에 서명했어요. 다른 분들이 모두 서명하면 메일로 알려 드려요.`);
  $('sg-done-link').replaceChildren(...(v.status==='completed'?[el('a',{className:'sg-btn',href:`/contract/${v.publicId}`},'계약 서명 증명서 보기')]:[]));
}
function show(v){
  view=v;$('sg-box').hidden=false;say('sg-title',v.title);say('sg-from',v.signers.find(s=>s.creator)?.name||'');say('sg-me',v.me.name);
  say('sg-doc',v.docName||'-');say('sg-hash',v.docHash);say('sg-no',v.publicId);say('sg-date',today());people(v);
  if(!$('sg-name').value)$('sg-name').value=v.me.name;
  if(v.me.signedAt||v.status!=='open')return finished(v);
  step(hash===v.docHash?2:1);
  if(!pad)pad=signPad($('sg-pad'),{nameOf:()=>$('sg-name').value,onChange:ready});
}
function ready(){
  const same=Boolean(hash&&hash===view?.docHash),signed=Boolean(pad?.ready()),agreed=$('sg-agree').checked;
  $('sg-go').disabled=!(same&&signed&&agreed);
  say('sg-why',!same?'먼저 받은 계약서 파일을 골라 같은 파일인지 확인해 주세요.':!signed?'서명란에 서명하거나 도장을 찍어 주세요.':!agreed?'동의에 표시해 주세요.':'');
  if(view?.status==='open'&&!view.me.signedAt)step(same?2:1);
}
async function pick(f){
  hash='';ready();if(!f)return;$('sg-check').className='sg-check';say('sg-check','확인 중…');
  try{hash=await sha256File(f);const ok=hash===view.docHash;$('sg-check').className=`sg-check ${ok?'ok':'bad'}`;
    say('sg-check',ok?`✓ 받은 계약서와 같은 파일이에요 (${f.name}).`:'✕ 계약서와 다른 파일이에요. 받은 파일을 그대로 골라 주세요.');
    // 정해 둔 서명 자리가 있으면 그 쪽을 보여 준다.
    $('sg-preview').replaceChildren();
    if(ok&&view.fields?.some(x=>x.signer===view.me.idx)&&docKind(f))openDoc(f).then(doc=>previewFields($('sg-preview'),{doc,fields:view.fields,mine:view.me.idx})).catch(()=>{});}
  catch(e){$('sg-check').className='sg-check bad';say('sg-check',e.message);}ready();
}
$('sg-file').onchange=()=>pick($('sg-file').files[0]);
const drop=$('sg-drop');
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over');});
drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');pick(e.dataTransfer.files[0]);});
$('sg-agree').onchange=ready;
$('sg-name').oninput=()=>{pad?.refresh();ready();};
$('sg-go').onclick=async()=>{
  const sig=pad?.value();if(!sig)return ready();
  $('sg-go').disabled=true;say('sg-go','서명을 기록하는 중…');
  try{await api(`/api/contract-sign/${token}`,{method:'POST',body:JSON.stringify({docHash:hash,name:$('sg-name').value,agree:true,...sig})});
    show(await api(`/api/contract-sign/${token}`));}
  catch(e){say('sg-why',e.message);say('sg-go','동의하고 서명합니다');ready();}
};
api(`/api/contract-sign/${token}`).then(show).catch(e=>{$('sg-msg').hidden=false;say('sg-msg',e.message);});
