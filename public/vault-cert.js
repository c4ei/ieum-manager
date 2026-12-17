// 증거 보관함 증명서(1.0.0.78): 기록한 파일의 지문·시각·체인 기록, 가진 파일이 기록된 것인지 확인.
import {$,say,el,when,api,sha256File} from './contract-common.js?v=10082';
const id=location.pathname.split('/').pop();let hashes=new Map();
api(`/api/vault/${id}`).then(v=>{
  $('vc-box').hidden=false;say('vc-name',v.name);say('vc-meta',`파일 ${v.items.length}개 · 만든 날 ${when(v.createdAt)}`);
  hashes=new Map(v.items.map(i=>[i.hash,i]));
  $('vc-items').replaceChildren(...v.items.map(i=>el('li',{},el('b',{},i.label||'파일'),i.note?` — ${i.note}`:'',el('br'),
    el('span',{className:'muted'},`파일 시각 ${when(i.takenAt)} · 기록 ${when(i.recordedAt)} · ${i.status==='confirmed'?'체인 확정':'기록 중'} `),
    el('a',{href:i.certificate},'증명서'),el('br'),el('code',{},i.hash))));
}).catch(e=>{$('vc-msg').hidden=false;say('vc-msg',e.message);});
$('vc-file').onchange=async()=>{
  $('vc-verify').replaceChildren();
  for(const f of $('vc-file').files){let line;try{const h=await sha256File(f),hit=hashes.get(h);line=hit?`${f.name}: 기록된 파일이에요 (${hit.label}, ${when(hit.recordedAt)}).`:`${f.name}: 이 보관함에 없는 파일이에요.`;}catch(e){line=`${f.name}: ${e.message}`;}
    $('vc-verify').append(el('li',{},line));}
};
$('vc-print').onclick=()=>print();
