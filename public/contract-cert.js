// 계약 서명 증명서(1.0.0.78, 서명란 1.0.0.79, 완료 PDF 1.0.0.82): 공개 링크(추측할 수 없는 번호)로 서명 기록과 체인 기록을 보여 주고, 가진 파일과 지문을 비교.
import {$,say,el,when,sha256File,api} from './contract-common.js?v=10082';
const id=location.pathname.split('/').pop();let doc='',data=null,picked=null;
const STATE={open:'서명 받는 중',completed:'모두 서명 완료',cancelled:'취소됨'};
api(`/api/contract/${id}`).then(c=>{
  doc=c.docHash;data=c;$('cc-box').hidden=false;$('cc-pdf').hidden=c.status!=='completed';say('cc-state',STATE[c.status]||c.status);$('cc-state').className=`badge ${c.status}`;
  say('cc-title',c.title);say('cc-doc',c.docName||'-');say('cc-hash',c.docHash);say('cc-done',when(c.completedAt));say('cc-manifest',c.manifestHash||'-');
  $('cc-signers').replaceChildren(...c.signers.map(s=>el('div',{className:'sg-sig'},
    el('div',{className:'im'},s.signature?el('img',{src:s.signature,alt:`${s.name} 서명`,className:s.mark==='seal'?'seal':''}):el('em',{},s.signedAt?'(서명 그림 없음)':'서명 전')),
    el('b',{},s.name),el('small',{},`${s.creator?'요청한 분':'서명한 분'} · ${s.email||''}`),el('small',{},s.signedAt?`${when(s.signedAt)} 서명`:'아직 서명하지 않았어요'))));
  const chain=c.chain;$('cc-chain').replaceChildren(...(!chain?['기록 준비 중']:[chain.status==='confirmed'?'기록 완료 ':'기록 중 ',
    chain.txHash?el('a',{href:`/tx/${chain.txHash}`},'거래 보기'):null,' · ',el('a',{href:`/proof/cert?hash=${c.docHash}${c.batchId?`&batch=${c.batchId}`:''}`},'계약서 공증 증명서'),
    c.manifestHash?[' · ',el('a',{href:`/proof/cert?hash=${c.manifestHash}${c.batchId?`&batch=${c.batchId}`:''}`},'서명 기록 공증 증명서')]:null].flat().filter(x=>x!=null)));
}).catch(e=>{$('cc-msg').hidden=false;say('cc-msg',e.message);});
$('cc-file').onchange=async()=>{const f=$('cc-file').files[0];picked=null;$('cc-make').disabled=true;if(!f)return;say('cc-verify','확인 중…');
  try{const h=await sha256File(f);if(h===doc)picked=f;$('cc-make').disabled=!picked;say('cc-verify',h===doc?'이 증명서의 계약서와 같은 파일이에요.':`다른 파일이에요 (지문 ${h}).`);}catch(e){say('cc-verify',e.message);}};
// 서명 완료 PDF: 무거운 라이브러리는 누를 때만 불러온다.
$('cc-make').onclick=async()=>{
  if(!picked||!data)return;$('cc-make').disabled=true;say('cc-make-msg','PDF를 만드는 중…');
  try{const {buildSignedPdf}=await import('./signed-pdf.js?v=10082');const r=await buildSignedPdf(picked,data);
    const a=el('a',{href:URL.createObjectURL(r.blob),download:r.name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    say('cc-make-msg',`${r.name} (${r.pages}쪽${r.originalPages?` · 계약서 ${r.originalPages}쪽 + 서명 확인서`:' · 서명 확인서'})를 내려받았어요.`);}
  catch(e){say('cc-make-msg',e.message||'PDF를 만들지 못했어요.');}
  $('cc-make').disabled=false;
};
$('cc-print').onclick=()=>print();
