// 서명 위치 지정(1.0.0.82): 계약서 쪽 위에 서명할 사람별 칸을 놓는다. 자리는 쪽 크기에 대한 비율(0~1)로만 기록한다.
import {el} from './contract-common.js?v=10084';

export const SIGNER_COLORS=['#1d4ed8','#b3261e','#0f766e','#7c3aed','#b45309','#be185d'];
const W=0.26,H=0.07,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),r4=v=>Math.round(v*10000)/10000;

export function fieldEditor(box,{doc,signers=[]}){
  let page=0,who=0,list=[];let people=signers;
  const canvas=el('canvas',{className:'fe-canvas'}),layer=el('div',{className:'fe-layer'}),stage=el('div',{className:'fe-stage'},canvas,layer);
  const chips=el('div',{className:'fe-who'}),pageLabel=el('span',{className:'fe-page'}),count=el('span',{className:'fe-count'});
  const prev=el('button',{type:'button',className:'fe-nav-btn',textContent:'‹ 앞쪽',onclick:()=>go(page-1)});
  const next=el('button',{type:'button',className:'fe-nav-btn',textContent:'뒤쪽 ›',onclick:()=>go(page+1)});
  const add=el('button',{type:'button',className:'fe-add',textContent:'＋ 이 쪽에 서명 칸 넣기',onclick:()=>{const n=list.filter(f=>f.page===page).length;place(0.62-n*0.03,0.82-n*0.09);}});
  box.replaceChildren(el('div',{className:'fe'},
    el('div',{className:'fe-bar'},el('span',{className:'fe-label',textContent:'서명할 사람'}),chips),
    el('div',{className:'fe-bar'},prev,pageLabel,next,add,count),stage,
    el('p',{className:'fe-hint',textContent:'사람을 고른 뒤 계약서를 누르면 그 자리에 서명 칸이 생겨요. 칸은 끌어서 옮기고, 오른쪽 아래 모서리로 크기를 바꿔요.'})));
  const color=i=>SIGNER_COLORS[i%SIGNER_COLORS.length];
  function drawChips(){
    chips.replaceChildren(...people.map(p=>el('button',{type:'button',className:`fe-chip${p.idx===who?' on':''}`,style:`--c:${color(p.idx)}`,textContent:p.name||(p.idx?`상대방 ${p.idx}`:'나'),onclick:()=>{who=p.idx;drawChips();}})));
  }
  function place(cx,cy){
    if(!people.some(p=>p.idx===who))who=people[0]?.idx??0;
    list.push({signer:who,page,x:r4(clamp(cx-W/2,0,1-W)),y:r4(clamp(cy-H/2,0,1-H)),w:W,h:H});drawBoxes();
  }
  function drawBoxes(){
    layer.replaceChildren(...list.map((f,i)=>f.page!==page?null:boxFor(f,i)).filter(Boolean));
    const n=list.length;
    count.textContent=n?`서명 칸 ${n}곳 · ${[...new Set(list.map(f=>f.page+1))].join(', ')}쪽`:'서명 칸 없음(서명 확인서 쪽에만 들어가요)';
  }
  function boxFor(f,i){
    const p=people.find(x=>x.idx===f.signer),b=el('div',{className:'fe-box',style:`--c:${color(f.signer)};left:${f.x*100}%;top:${f.y*100}%;width:${f.w*100}%;height:${f.h*100}%`},
      el('span',{className:'fe-name',textContent:`${p?.name||'서명'} 서명`}),
      el('button',{type:'button',className:'fe-del',textContent:'×',title:'이 칸 빼기',onclick:e=>{e.stopPropagation();list.splice(i,1);drawBoxes();}}),
      el('span',{className:'fe-size'}));
    b.addEventListener('pointerdown',e=>{
      if(e.target.classList.contains('fe-del'))return;
      e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);
      const rect=layer.getBoundingClientRect(),start={x:e.clientX,y:e.clientY,f:{...f}},resize=e.target.classList.contains('fe-size');
      const move=ev=>{const dx=(ev.clientX-start.x)/rect.width,dy=(ev.clientY-start.y)/rect.height;
        if(resize){f.w=r4(clamp(start.f.w+dx,0.06,1-f.x));f.h=r4(clamp(start.f.h+dy,0.025,1-f.y));}
        else{f.x=r4(clamp(start.f.x+dx,0,1-f.w));f.y=r4(clamp(start.f.y+dy,0,1-f.h));}
        b.style.left=`${f.x*100}%`;b.style.top=`${f.y*100}%`;b.style.width=`${f.w*100}%`;b.style.height=`${f.h*100}%`;};
      const up=()=>{b.removeEventListener('pointermove',move);b.removeEventListener('pointerup',up);b.removeEventListener('pointercancel',up);};
      b.addEventListener('pointermove',move);b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);
    });
    return b;
  }
  layer.addEventListener('pointerdown',e=>{if(e.target!==layer)return;const r=layer.getBoundingClientRect();place((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);});
  async function go(i){
    page=clamp(i,0,doc.pages-1);pageLabel.textContent=`${page+1} / ${doc.pages}쪽`;prev.disabled=page===0;next.disabled=page>=doc.pages-1;
    await doc.render(page,canvas,Math.min(stage.clientWidth||640,760));drawBoxes();
  }
  drawChips();go(0);
  return {
    fields:()=>list.filter(f=>people.some(p=>p.idx===f.signer)).map(f=>({...f})),
    setFields(next){list=(next||[]).map(f=>({...f}));drawBoxes();},
    setSigners(next){people=next;list=list.filter(f=>people.some(p=>p.idx===f.signer));if(!people.some(p=>p.idx===who))who=people[0]?.idx??0;drawChips();drawBoxes();},
    refit(){go(page);}
  };
}

// 서명 화면 미리보기: 한 쪽을 그리고 내 칸만 진하게 표시한다.
export async function previewFields(box,{doc,fields,mine}){
  const my=fields.filter(f=>f.signer===mine);if(!doc||!my.length){box.replaceChildren();return;}
  const pages=[...new Set(my.map(f=>f.page))].filter(p=>p<doc.pages);if(!pages.length){box.replaceChildren();return;}
  let i=0;const canvas=el('canvas',{className:'fe-canvas'}),layer=el('div',{className:'fe-layer'}),stage=el('div',{className:'fe-stage fe-ro'},canvas,layer),label=el('span',{className:'fe-page'});
  const prev=el('button',{type:'button',className:'fe-nav-btn',textContent:'‹',onclick:()=>show(i-1)}),next=el('button',{type:'button',className:'fe-nav-btn',textContent:'›',onclick:()=>show(i+1)});
  box.replaceChildren(el('div',{className:'fe'},el('div',{className:'fe-bar'},el('b',{textContent:'내 서명이 들어갈 자리'}),pages.length>1?prev:null,label,pages.length>1?next:null),stage));
  async function show(k){i=clamp(k,0,pages.length-1);const p=pages[i];label.textContent=`${p+1}쪽${pages.length>1?` (${i+1}/${pages.length})`:''}`;
    await doc.render(p,canvas,Math.min(stage.clientWidth||600,700));
    layer.replaceChildren(...fields.filter(f=>f.page===p).map(f=>el('div',{className:`fe-box${f.signer===mine?' mine':' other'}`,style:`--c:${f.signer===mine?'#a8834a':'#9ca3af'};left:${f.x*100}%;top:${f.y*100}%;width:${f.w*100}%;height:${f.h*100}%`},
      el('span',{className:'fe-name',textContent:f.signer===mine?'여기에 내 서명':'다른 분 서명'}))));}
  show(0);
}
