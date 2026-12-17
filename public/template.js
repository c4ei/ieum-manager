// 계약서 서식 작성(1.0.0.83): 칸을 채우면 한글 PDF 미리보기, 내려받기, 서명 칸이 정해진 채로 서명 요청 화면으로 넘기기.
import {templateBySlug,defaults,validate,signerOrder,blocksOf} from './contract-templates.js?v=10084';
import {el,saveBlob} from './contract-common.js?v=10084';

const $=id=>document.getElementById(id);
const t=templateBySlug(document.querySelector('main[data-slug]')?.dataset.slug);
const DRAFT='ieum-contract-draft';
let values=t?defaults(t):{},last=null,timer=null,busy=0;

function input(f){
  const common={id:`tp-${f.id}`,name:f.id};let node;
  if(f.type==='select')node=el('select',common,...f.options.map(o=>el('option',{value:o,textContent:o,selected:values[f.id]===o})));
  else if(f.type==='textarea')node=el('textarea',{...common,rows:3,placeholder:f.placeholder||'',value:values[f.id]??''});
  else if(f.type==='check'){node=el('input',{...common,type:'checkbox',checked:Boolean(values[f.id])});return when(el('label',{className:'check tpl-check'},node,' ',f.label),f);}
  else node=el('input',{...common,type:f.type==='money'?'text':f.type||'text',inputMode:f.type==='money'||f.type==='number'?'decimal':undefined,step:f.step||undefined,placeholder:f.placeholder||'',value:values[f.id]??''});
  return when(el('label',{className:`field${f.required?' req':''}`},f.label,node,f.help?el('small',{className:'muted',textContent:f.help}):null,
    f.type==='money'?el('small',{className:'tpl-money',id:`tp-${f.id}-ko`}):null),f);
}
const when=(node,f)=>{if(f.when)node.dataset.when=f.when;return node;};
function buildForm(){
  const form=$('tp-form'),parts=[];let box=null,days=null;
  for(const f of t.fields){
    if(f.section){box=el('fieldset',{className:'tpl-set'},el('legend',{textContent:f.section}));parts.push(box);days=null;continue;}
    if(f.type==='hidden')continue;
    if(f.group==='days'){if(!days){days=el('div',{className:'tpl-days'});box.append(days);}days.append(input(f));continue;}
    (box||form).append(input(f));
  }
  form.replaceChildren(...parts);
  $('tp-me').replaceChildren(...t.parties.filter(p=>!p.optional).map(p=>el('option',{value:p.key,textContent:p.label,selected:p.key===t.creatorDefault})));
  for(const f of t.fields)if(f.type==='hidden')values[f.id]=f.value;
  form.addEventListener('input',onInput);form.addEventListener('change',onInput);$('tp-me').onchange=()=>refresh(true);
  refresh(true);
}
const money=s=>{const n=Number(String(s||'').replace(/[^\d]/g,''));return n?n:null;};
function read(){
  for(const f of t.fields){if(!f.id||f.type==='hidden')continue;const n=$(`tp-${f.id}`);if(!n)continue;
    values[f.id]=f.type==='check'?n.checked:f.type==='money'?(money(n.value)??''):n.value;
    if(f.type==='money'){const k=$(`tp-${f.id}-ko`);if(k)k.textContent=money(n.value)?`${money(n.value).toLocaleString('ko-KR')}원`:'';}}
  document.querySelectorAll('[data-when]').forEach(x=>{if(x.dataset.when)x.hidden=!values[x.dataset.when];});
}
function onInput(){refresh(false);}
function refresh(now){clearTimeout(timer);read();showWarn();timer=setTimeout(render,now?0:450);}
function issues(){return validate(t,values);}
function showWarn(){
  const list=issues(),missing=list.filter(x=>x.level==='missing'),rest=list.filter(x=>x.level!=='missing');
  $('tp-warn').replaceChildren(...rest.map(x=>el('p',{className:`tpl-w ${x.level}`,textContent:x.text})),
    ...(missing.length?[el('p',{className:'tpl-w missing',textContent:`아직 비어 있는 칸 ${missing.length}개 (빈칸은 밑줄로 남아요): ${missing.slice(0,4).map(x=>x.text.replace(/을\(를\) 적어 주세요\./,'')).join(', ')}${missing.length>4?' …':''}`})]:[]));
  const blocked=rest.some(x=>x.level==='block');$('tp-pdf').disabled=blocked;$('tp-sign').disabled=blocked;
}
async function build(){
  const order=signerOrder(t,values,$('tp-me').value),idx=new Map(order.map((p,i)=>[p.key,i]));
  const {renderTemplatePdf}=await import('./template-pdf.js?v=10084');
  const r=await renderTemplatePdf(blocksOf(t,values),{signerOf:k=>idx.get(k)??null,title:t.name});
  return {...r,order};
}
async function render(){
  const my=++busy;
  try{const key=stateKey(),r=await build();if(my!==busy)return;last={...r,key};
    const {openDoc}=await import('./doc-view.js?v=10084');
    const doc=await openDoc(new File([r.bytes],'p.pdf',{type:'application/pdf'})),box=$('tp-preview'),w=Math.min(box.clientWidth||520,560);
    const canvases=[];for(let i=0;i<doc.pages;i++){const c=el('canvas',{className:'tpl-page-canvas'});await doc.render(i,c,w);canvases.push(c);}
    if(my!==busy)return;box.replaceChildren(...canvases);
    $('tp-msg').textContent=r.missing.length?`글꼴에 없는 글자(${r.missing.join('')})는 ○로 바뀌었어요.`:'';
  }catch(e){if(my===busy)$('tp-msg').textContent=e.message||'미리보기를 만들지 못했어요.';}
}
const fileName=()=>`ieum-${t.slug}-${new Date().toISOString().slice(0,10)}.pdf`;
const stateKey=()=>JSON.stringify([values,$('tp-me').value]);
// 미리보기로 이미 만든 PDF가 지금 입력과 같으면 누른 즉시(기다림 없이) 내려받는다. 휴대폰 브라우저는 기다린 뒤의 내려받기를 막기도 한다.
$('tp-pdf').onclick=async()=>{
  try{read();const key=stateKey(),r=last?.key===key?last:await build();
    saveBlob(new Blob([r.bytes],{type:'application/pdf'}),fileName(),$('tp-dl'));
    window.ieumFunnel?.('check');$('tp-msg').textContent='PDF를 만들었어요. 서명받으려면 "이 계약서로 서명 요청"을 누르세요.';}
  catch(e){$('tp-msg').textContent=e.message;}
};
// 서명 요청: PDF와 서명 칸, 이름을 이 브라우저 탭에만 잠시 두고 계약·서명 화면이 이어받는다.
$('tp-sign').onclick=async()=>{
  const errs=issues().filter(x=>x.level!=='warn');
  if(errs.length){$('tp-msg').textContent=`먼저 고쳐 주세요: ${errs[0].text}`;return;}
  try{read();const r=await build();let bin='';const u8=new Uint8Array(r.bytes);for(let i=0;i<u8.length;i+=0x8000)bin+=String.fromCharCode(...u8.subarray(i,i+0x8000));
    const others=r.order.slice(1).map(p=>({name:values[`${p.key}_name`]||'',label:p.label}));
    sessionStorage.setItem(DRAFT,JSON.stringify({title:`${t.short} - ${values[`${r.order[1].key}_name`]||''}`.replace(/ - $/,''),docName:fileName(),b64:btoa(bin),fields:r.fields,me:values[`${r.order[0].key}_name`]||'',others,from:t.slug,at:Date.now()}));
    window.ieumFunnel?.('job');location.href='/contracts#from-template';}
  catch(e){$('tp-msg').textContent=e.message||'넘기지 못했어요. PDF를 내려받아 계약·서명에서 올려 주세요.';}
};
if(t)buildForm();
