// 서명란(1.0.0.79): 손글씨 서명(캔버스) 또는 이름으로 만든 도장. 결과는 작은 PNG(data URL)로 돌려준다.
import {el} from './contract-common.js?v=10079';

const INK='#16233f',SEAL='#b3261e',MAX_CHARS=88_000;
const serif='"Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif';

// 도장: 한글 2자는 세로 한 줄, 3자는 '인'을 붙여 2×2, 4자는 2×2(오른쪽 줄부터 위→아래). 그 밖은 둥근 도장.
export function drawSeal(name,size=220){
  const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');
  let t=[...String(name||'').replace(/\s+/g,'')].slice(0,4);const hangul=t.length>=2&&t.every(ch=>/[가-힣]/.test(ch));
  g.strokeStyle=g.fillStyle=SEAL;g.textAlign='center';g.textBaseline='middle';
  if(hangul){
    if(t.length===3)t.push('인');
    const pad=size*.07,w=size-pad*2;g.lineWidth=size*.045;
    g.beginPath();g.roundRect?g.roundRect(pad,pad,w,w,size*.09):g.rect(pad,pad,w,w);g.stroke();
    if(t.length===2){g.font=`700 ${size*.36}px ${serif}`;g.fillText(t[0],size/2,size*.33);g.fillText(t[1],size/2,size*.69);}
    else{g.font=`700 ${size*.33}px ${serif}`;const R=size*.69,L=size*.31,T=size*.33,B=size*.69;
      [[R,T],[R,B],[L,T],[L,B]].forEach(([x,y],i)=>g.fillText(t[i],x,y));}
  }else{
    const label=String(name||'').trim().slice(0,14)||'SIGN';g.lineWidth=size*.04;
    g.beginPath();g.arc(size/2,size/2,size*.43,0,Math.PI*2);g.stroke();
    g.lineWidth=size*.015;g.beginPath();g.arc(size/2,size/2,size*.36,0,Math.PI*2);g.stroke();
    let fs=size*.2;g.font=`700 ${fs}px ${serif}`;while(g.measureText(label).width>size*.62&&fs>10){fs-=2;g.font=`700 ${fs}px ${serif}`;}
    g.fillText(label,size/2,size/2);
  }
  // 인주 자국: 고르게 찍히지 않은 느낌으로 몇 군데를 비운다(같은 이름이면 같은 모양).
  let seed=[...String(name)].reduce((a,ch)=>(a*31+ch.charCodeAt(0))>>>0,7);const rnd=()=>((seed=(seed*1103515245+12345)>>>0)/4294967296);
  g.globalCompositeOperation='destination-out';
  for(let i=0;i<140;i++){g.globalAlpha=.25+rnd()*.5;g.beginPath();g.arc(rnd()*size,rnd()*size,rnd()*size*.012+.5,0,Math.PI*2);g.fill();}
  g.globalAlpha=1;g.globalCompositeOperation='source-over';
  return c;
}

// 그린 부분만 잘라 가로 최대 width로 줄인다.
function trimmed(src,width=480){
  const g=src.getContext('2d'),{width:w,height:h}=src,d=g.getImageData(0,0,w,h).data;
  let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[(y*w+x)*4+3]>8){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
  if(x1<0)return null;
  const p=Math.round(Math.max(w,h)*.02),sx=Math.max(0,x0-p),sy=Math.max(0,y0-p),sw=Math.min(w,x1+p)-sx,sh=Math.min(h,y1+p)-sy;
  const k=Math.min(1,width/sw),out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k));out.height=Math.max(1,Math.round(sh*k));
  out.getContext('2d').drawImage(src,sx,sy,sw,sh,0,0,out.width,out.height);return out;
}
function toPng(canvas){
  let c=canvas,url=c.toDataURL('image/png');
  while(url.length>MAX_CHARS&&c.width>120){const n=document.createElement('canvas');n.width=Math.round(c.width*.8);n.height=Math.round(c.height*.8);n.getContext('2d').drawImage(c,0,0,n.width,n.height);c=n;url=c.toDataURL('image/png');}
  return url;
}

// 서명란을 만들어 box에 넣는다. nameOf(): 도장에 쓸 이름. onChange(ready): 서명이 생기거나 지워질 때.
export function signPad(box,{nameOf=()=>'',onChange=()=>{}}={}){
  let mode='draw',strokes=0,last=null,lastT=0,width=2.4;
  const canvas=el('canvas',{className:'sp-canvas',ariaLabel:'서명 그리는 곳'});
  const hint=el('span',{className:'sp-hint',textContent:'여기에 서명해 주세요'});
  const area=el('div',{className:'sp-area'},hint,canvas,el('span',{className:'sp-x',textContent:'✕'}),el('span',{className:'sp-line'}));
  const seal=el('div',{className:'sp-seal',hidden:true});
  const tabs=el('div',{className:'sp-tabs',role:'tablist'});
  const tab=(k,label)=>el('button',{type:'button',className:'sp-tab',textContent:label,onclick:()=>setMode(k)});
  const tDraw=tab('draw','직접 서명'),tSeal=tab('seal','도장 찍기');tabs.append(tDraw,tSeal);
  const clear=el('button',{type:'button',className:'sp-clear',textContent:'지우기',onclick:()=>reset()});
  box.replaceChildren(el('div',{className:'sp'},el('div',{className:'sp-top'},tabs,clear),area,seal));
  const g=canvas.getContext('2d');
  function size(){const r=canvas.getBoundingClientRect(),dpr=Math.min(3,window.devicePixelRatio||1);if(!r.width)return;
    canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);g.setTransform(dpr,0,0,dpr,0,0);g.lineCap=g.lineJoin='round';g.strokeStyle=INK;strokes=0;hint.hidden=false;onChange(ready());}
  function reset(){if(mode==='draw')size();else renderSeal();}
  function point(e){const r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top,t:performance.now()};}
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();canvas.setPointerCapture(e.pointerId);last=point(e);lastT=last.t;width=2.6;hint.hidden=true;
    g.beginPath();g.fillStyle=INK;g.arc(last.x,last.y,1.2,0,Math.PI*2);g.fill();});
  canvas.addEventListener('pointermove',e=>{if(!last)return;e.preventDefault();const p=point(e),dist=Math.hypot(p.x-last.x,p.y-last.y);if(dist<1.2)return;
    const v=dist/Math.max(1,p.t-lastT),target=Math.max(1.1,Math.min(3.4,3.6-v*1.4));width=width*.65+target*.35;
    const mx=(last.x+p.x)/2,my=(last.y+p.y)/2;g.lineWidth=width;g.beginPath();g.moveTo(last.mx??last.x,last.my??last.y);g.quadraticCurveTo(last.x,last.y,mx,my);g.stroke();
    last={...p,mx,my};lastT=p.t;});
  const end=()=>{if(!last)return;last=null;strokes++;onChange(ready());};
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('pointerleave',end);
  function renderSeal(){const n=nameOf().trim();seal.replaceChildren(n?drawSeal(n):el('p',{className:'sp-hint',textContent:'서명할 이름을 먼저 적어 주세요'}));onChange(ready());}
  function setMode(k){mode=k;tDraw.classList.toggle('on',k==='draw');tSeal.classList.toggle('on',k==='seal');area.hidden=k!=='draw';seal.hidden=k!=='seal';
    clear.hidden=k!=='draw';if(k==='seal')renderSeal();else size();}
  function ready(){return mode==='draw'?strokes>0:Boolean(nameOf().trim());}
  window.addEventListener('resize',()=>{if(mode==='draw'&&!strokes)size();});
  setMode('draw');
  return {
    ready,
    refresh(){if(mode==='seal')renderSeal();},
    fit(){if(mode==='draw'&&!strokes)size();},
    value(){if(!ready())return null;
      const c=mode==='seal'?seal.querySelector('canvas'):trimmed(canvas);if(!c)return null;
      return {signature:toPng(c),mark:mode};}
  };
}
