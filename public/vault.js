// 증거 보관함(1.0.0.78): 보관함을 고르고 사진·파일을 골라 지문만 이음체인에 기록.
import {$,say,el,when,short,sha256File,api,loginUrl} from './contract-common.js?v=10082';
let folders=[],pending=[];
async function usage(){
  try{const d=await api('/api/proof/account');say('vt-usage',`이번 달 공증 한도 ${d.usage.used}/${d.usage.quota}건 사용 · 파일 1개 = 1건 `);$('vt-usage').append(el('a',{href:'/proof/api',textContent:'요금제 보기'}));return true;}
  catch(e){if(e.status===401){$('vt-login').hidden=false;$('vt-login-link').href=loginUrl();return false;}throw e;}
}
async function loadFolders(select){
  folders=(await api('/api/proof/account/vault')).folders;
  $('vt-folder').replaceChildren(...(folders.length?folders.map(f=>el('option',{value:f.id,textContent:`${f.name} (${f.items}개)`})):[el('option',{value:'',textContent:'먼저 보관함을 만들어 주세요'})]));
  if(select)$('vt-folder').value=select;showCert();
}
function showCert(){const f=folders.find(x=>x.id===$('vt-folder').value);$('vt-cert').hidden=!f||!f.items;if(f)$('vt-cert').href=`/vault/${f.public_id}`;ready();}
const ready=()=>{$('vt-go').disabled=!(pending.length&&$('vt-folder').value&&pending.every(p=>p.hash));};
$('vt-folder').onchange=showCert;
$('vt-create').onclick=async()=>{try{const r=await api('/api/proof/account/vault',{method:'POST',body:JSON.stringify({name:$('vt-new').value})});$('vt-new').value='';await loadFolders(r.folder.id);}catch(e){say('vt-msg',e.message);}};
$('vt-files').onchange=async()=>{
  pending=[...$('vt-files').files].slice(0,100).map(f=>({file:f,hash:'',note:el('input',{maxLength:300,placeholder:'메모 (선택, 예: 거실 벽 곰팡이)'})}));
  $('vt-pending').replaceChildren(...pending.map(p=>{p.line=el('span',{className:'muted'},'지문 만드는 중…');return el('li',{},el('b',{},p.file.name),' ',p.line,p.note);}));ready();
  for(const p of pending){try{p.hash=await sha256File(p.file);p.line.textContent=` 지문 ${short(p.hash)} · ${when(new Date(p.file.lastModified).toISOString())}`;}catch(e){p.line.textContent=e.message;}}
  ready();
};
$('vt-go').onclick=async()=>{
  $('vt-go').disabled=true;say('vt-msg','이음체인에 기록하는 중…');
  try{
    const items=pending.filter(p=>p.hash).map(p=>({hash:p.hash,label:p.file.name,note:p.note.value,takenAt:new Date(p.file.lastModified).toISOString()}));
    const r=await api(`/api/proof/account/vault/${$('vt-folder').value}/items`,{method:'POST',body:JSON.stringify({items})});
    window.ieumFunnel?.('job');say('vt-msg',`${items.length}개를 기록했어요${r.batch?.status==='confirmed'?' (체인 확정)':''}. 원본 파일은 꼭 보관하세요.`);
    pending=[];$('vt-files').value='';$('vt-pending').replaceChildren();await loadFolders($('vt-folder').value);await usage();
  }catch(e){say('vt-msg',e.message);ready();}
};
usage().then(ok=>{if(ok){$('vt-main').hidden=false;return loadFolders();}}).catch(e=>say('vt-msg',e.message));
