// 계약 서명(1.0.0.78): 메일 링크의 토큰으로 들어와, 받은 파일 지문이 같은지 확인한 뒤 동의.
import {$,say,el,when,sha256File,api} from './contract-common.js?v=10078';
const token=location.pathname.split('/').pop();let view=null,hash='';
function show(v){
  view=v;$('sg-box').hidden=false;say('sg-title',v.title);say('sg-from',v.signers.find(s=>s.creator)?.name||'');say('sg-me',`${v.me.name} (${v.me.email})`);
  say('sg-doc',v.docName||'-');say('sg-hash',v.docHash);
  $('sg-signers').replaceChildren(el('ul',{className:'plain'},...v.signers.map(s=>el('li',{},s.name,' — ',s.signedAt?`서명 ${when(s.signedAt)}`:'서명 전'))));
  if(!$('sg-name').value)$('sg-name').value=v.me.name;
  const done=v.me.signedAt||v.status!=='open';$('sg-form').hidden=done;
  $('sg-done').replaceChildren(...(v.me.signedAt?[`서명했어요 (${when(v.me.signedAt)}). `]:v.status==='cancelled'?['취소된 계약이에요.']:[]),
    ...(v.status==='completed'?['모두 서명했어요. ',el('a',{href:`/contract/${v.publicId}`},'증명서 보기')]:v.me.signedAt?['다른 분들이 모두 서명하면 메일로 알려 드려요.']:[]));
}
const ready=()=>{$('sg-go').disabled=!(hash&&hash===view?.docHash&&$('sg-agree').checked);};
$('sg-file').onchange=async()=>{hash='';ready();const f=$('sg-file').files[0];if(!f)return;say('sg-check','확인 중…');
  try{hash=await sha256File(f);say('sg-check',hash===view.docHash?'받은 계약서와 같은 파일이에요.':'계약서와 다른 파일이에요. 받은 파일을 그대로 골라 주세요.');}catch(e){say('sg-check',e.message);}ready();};
$('sg-agree').onchange=ready;
$('sg-go').onclick=async()=>{
  $('sg-go').disabled=true;
  try{const r=await api(`/api/contract-sign/${token}`,{method:'POST',body:JSON.stringify({docHash:hash,name:$('sg-name').value,agree:true})});
    show(await api(`/api/contract-sign/${token}`));if(r.completed)say('sg-done','모두 서명했어요. 이음체인에 기록하는 중이에요. 증명서 링크를 메일로 보내 드려요.');}
  catch(e){say('sg-check',e.message);ready();}
};
api(`/api/contract-sign/${token}`).then(show).catch(e=>{$('sg-msg').hidden=false;say('sg-msg',e.message);});
