// 계약·서명 샘플(1.0.0.83): 가짜 차용증으로 서식 PDF와 서명 완료 PDF를 이 기기에서 만들어 보여 준다. 서버를 부르지 않는다.
import {templateBySlug,defaults,signerOrder,blocksOf} from './contract-templates.js?v=10083';
import {el} from './contract-common.js?v=10082';
import {drawSeal} from './sign-pad.js?v=10082';

const $=id=>document.getElementById(id),t=templateBySlug('loan');
const V={...defaults(t),amount:5000000,lend_date:'2026-12-01',lend_method:'계좌 이체',purpose:'(샘플) 이사 비용',rate:'5',interest_day:'25',
  due_date:'2027-11-30',repay_type:'갚는 날에 한꺼번에',account:'(샘플) 이음은행 000-0000-0000',late_rate:'',accel:true,
  lender_name:'김이음',lender_addr:'(샘플) 서울시 ○○구 ○○로 00',lender_phone:'010-0000-0000',
  borrower_name:'박체인',borrower_birth:'1990-01-01',borrower_addr:'(샘플) 부산시 ○○구 ○○로 00',borrower_phone:'010-0000-0000',sign_date:'2026-12-01'};
const hex=async b=>'0x'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
function handSign(){
  const c=document.createElement('canvas');c.width=420;c.height=140;const g=c.getContext('2d');g.strokeStyle='#16233f';g.lineCap=g.lineJoin='round';g.lineWidth=3.2;
  g.beginPath();g.moveTo(20,95);for(let x=20;x<=300;x+=4)g.lineTo(x,80-Math.sin(x/22)*30-Math.cos(x/9)*6);g.stroke();
  g.beginPath();g.moveTo(250,30);g.quadraticCurveTo(330,140,400,60);g.stroke();return c.toDataURL('image/png');
}
let doc=null;
async function makeDoc(){
  if(doc)return doc;
  const {renderTemplatePdf}=await import('./template-pdf.js?v=10083');
  const order=signerOrder(t,V,'lender'),idx=new Map(order.map((p,i)=>[p.key,i]));
  doc=await renderTemplatePdf(blocksOf(t,V),{signerOf:k=>idx.get(k)??null,title:'(샘플) 차용증'});return doc;
}
function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
async function preview(bytes){
  const {openDoc}=await import('./doc-view.js?v=10082');const d=await openDoc(new File([bytes],'s.pdf',{type:'application/pdf'})),box=$('sm-preview'),w=Math.min(box.clientWidth||600,620),list=[];
  for(let i=0;i<d.pages;i++){const c=el('canvas',{className:'tpl-page-canvas'});await d.render(i,c,w);list.push(c);}box.replaceChildren(...list);
}
async function run(kind){
  $('sm-msg').textContent='만드는 중…';
  try{const d=await makeDoc();
    if(kind==='doc'){download(d.bytes,'sample-loan.pdf');await preview(d.bytes);$('sm-msg').textContent='샘플 차용증 PDF예요. 서명란 자리는 서명 요청 때 자동으로 서명 칸이 돼요.';return;}
    const docHash=await hex(d.bytes),now=new Date().toISOString();
    const c={title:'(샘플) 차용증 - 박체인',docName:'sample-loan.pdf',docHash,publicId:'SAMPLE0000000000',status:'completed',completedAt:now,fields:d.fields,
      signers:[{name:'김이음',email:'ki****@example.com',creator:true,signedAt:now,mark:'seal',signature:drawSeal('김이음').toDataURL('image/png')},
        {name:'박체인',email:'pa****@example.com',creator:false,signedAt:now,mark:'draw',signature:handSign()}],
      manifestHash:await hex(new TextEncoder().encode(`sample:${docHash}`)),chain:{status:'confirmed',txHash:null},certUrl:`${location.origin}/contracts/sample`,qr:null};
    const {buildSignedPdf}=await import('./signed-pdf.js?v=10082');const r=await buildSignedPdf(new File([d.bytes],'sample-loan.pdf',{type:'application/pdf'}),c);
    const bytes=new Uint8Array(await r.blob.arrayBuffer());download(bytes,'sample-loan-signed.pdf');await preview(bytes);
    $('sm-msg').textContent=`샘플 서명 완료 PDF(${r.pages}쪽)예요. 서명란에 두 사람의 서명이 들어가고 마지막 쪽에 서명 확인서가 붙어요.`;
  }catch(e){$('sm-msg').textContent=e.message||'샘플을 만들지 못했어요.';}
}
$('sm-doc').onclick=()=>run('doc');$('sm-signed').onclick=()=>run('signed');
