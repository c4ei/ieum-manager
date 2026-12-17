// 서식 → 한글 PDF(1.0.0.83): 브라우저 안에서 글을 줄 바꿈·쪽 나눔해 그리고, 서명란 자리를 서명 칸(비율)으로 돌려준다.
import {PDFDocument,rgb} from '/vendor/pdf-lib.min.js';
import fontkit from '/vendor/fontkit.min.js';

const PAGE={w:595.28,h:841.89},M={l:62,r:62,t:64,b:64},INK=rgb(0.11,0.1,0.09),SOFT=rgb(0.42,0.39,0.35),RULE=rgb(0.8,0.76,0.68);
let fonts={};
async function fontBytes(kind){
  if(!fonts[kind])fonts[kind]=fetch(`/vendor/fonts/ieum-kr-${kind}.ttf?v=10083`).then(r=>{if(!r.ok)throw new Error('글꼴을 받지 못했어요.');return r.arrayBuffer();});
  return fonts[kind];
}
// 작은 글꼴(한글 2,350자)에 없는 글자가 있으면 한글 전체 글꼴을 쓴다.
async function pickFont(text){
  const small=await fontBytes('ks'),f=fontkit.create(new Uint8Array(small));
  const miss=[...new Set([...text])].filter(c=>c.trim()&&!f.hasGlyphForCodePoint(c.codePointAt(0)));
  if(!miss.length)return {bytes:small,missing:[]};
  const full=await fontBytes('full'),g=fontkit.create(new Uint8Array(full));
  return {bytes:full,missing:miss.filter(c=>!g.hasGlyphForCodePoint(c.codePointAt(0)))};
}
const textOf=blocks=>blocks.map(b=>[b.text||'',b.label||'',b.n||'',...(b.head||[]),...(b.rows||[]).flat(),...(b.parties||[]).flatMap(p=>[p.label,...p.lines.flat()])].join('')).join('');

export async function renderTemplatePdf(blocks,{signerOf=()=>null,title='계약서'}={}){
  const {bytes,missing}=await pickFont(textOf(blocks)+'(서명)·-1234567890/');
  const doc=await PDFDocument.create();doc.registerFontkit(fontkit);
  const font=await doc.embedFont(bytes,{subset:false}); // fontkit 부분 글꼴(subset)은 한글 글자가 빠지는 문제가 있어 글꼴을 통째로 넣는다(약 470KB)
  const clean=s=>[...String(s)].map(c=>missing.includes(c)?'○':c).join('');
  let page=null,y=0;const fields=[];
  const W=PAGE.w-M.l-M.r,width=(s,size)=>font.widthOfTextAtSize(s,size);
  const newPage=()=>{page=doc.addPage([PAGE.w,PAGE.h]);y=PAGE.h-M.t;};
  const need=h=>{if(!page||y-h<M.b)newPage();};
  const wrap=(text,size,max)=>{const out=[];
    for(const para of clean(text).split('\n')){let line='';
      for(const word of para.split(/(\s+)/)){
        if(width(line+word,size)<=max){line+=word;continue;}
        if(line.trim()){out.push(line.trimEnd());line='';}
        let w=word.replace(/^\s+/,'');
        while(width(w,size)>max){let k=w.length;while(k>1&&width(w.slice(0,k),size)>max)k--;out.push(w.slice(0,k));w=w.slice(k);}
        line=w;}
      out.push(line.trimEnd());}
    return out;};
  const draw=(s,x,yy,size,{bold=false,color=INK}={})=>{s=clean(s);page.drawText(s,{x,y:yy,size,font,color});if(bold)page.drawText(s,{x:x+0.35,y:yy,size,font,color});};
  const para=(text,{size=10.5,indent=0,lead=1.75,bold=false,center=false,color=INK}={})=>{
    for(const l of wrap(text,size,W-indent)){need(size*lead);y-=size*lead;draw(l,center?M.l+(W-width(l,size))/2:M.l+indent,y,size,{bold,color});}};
  newPage();
  for(const b of blocks){
    if(b.t==='title'){
      // 제목 길이에 맞춰 22pt에서 16pt까지 줄이고, 그래도 길면 두 줄 이상 가운데 정렬.
      let s=22;const tt=clean(b.text);while(s>16&&width(tt,s)>W)s-=1;
      const lines=width(tt,s)>W?wrap(tt,s,W):[tt];y-=10;need(s*1.4*lines.length+16);
      lines.forEach((l,i)=>{y-=i?s*1.35:s+2;draw(l,M.l+(W-width(l,s))/2,y,s,{bold:true});});y-=8;
      page.drawLine({start:{x:M.l,y},end:{x:M.l+W,y},thickness:1.6,color:INK});page.drawLine({start:{x:M.l,y:y-3},end:{x:M.l+W,y:y-3},thickness:0.6,color:INK});y-=10;}
    else if(b.t==='big'){y-=6;para(b.text,{size:15,bold:true,center:true,lead:2});y-=6;}
    else if(b.t==='p')para(b.text,{indent:b.indent?18:0,center:b.center,color:b.center?SOFT:INK});
    else if(b.t==='item'){y-=4;const head=`${b.n}${/^\d+$/.test(b.n)?'.':''} ${b.label}`,size=10.5;
      if(!b.text){para(head,{bold:true});continue;}
      const hw=width(clean(head),size)+10,lines=wrap(b.text,size,W-hw);
      need(size*1.75);y-=size*1.75;draw(head,M.l,y,size,{bold:true});draw(lines[0]||'',M.l+hw,y,size);
      for(const l of lines.slice(1)){need(size*1.75);y-=size*1.75;draw(l,M.l+hw,y,size);}}
    else if(b.t==='table'){const cols=b.head.length,cw=W/cols,rh=22,size=9.5;need(rh*(b.rows.length+1)+8);y-=6;
      [b.head,...b.rows].forEach((row,ri)=>{y-=rh;row.forEach((c,ci)=>{const x=M.l+ci*cw;page.drawRectangle({x,y,width:cw,height:rh,borderColor:RULE,borderWidth:0.8,color:ri===0?rgb(0.96,0.94,0.89):undefined});
        const s=clean(c);draw(s,x+(cw-width(s,size))/2,y+7,size,{bold:ri===0||ci===0});});});y-=4;}
    else if(b.t==='date'){need(230);y-=14;para(b.text,{size:12,center:true,lead:2});y-=6;}
    else if(b.t==='sign'){
      const n=b.parties.length,cols=n>2?3:2,gap=12,bw=(W-gap*(cols-1))/cols,size=9.5,lineH=15;
      const rowsOf=p=>p.lines.flatMap(([kk,vv])=>wrap(`${kk} : ${vv}`,size,bw-20));
      for(let i=0;i<n;i+=cols){
        const group=b.parties.slice(i,i+cols),bh=Math.max(...group.map(p=>rowsOf(p).length))*lineH+96;
        need(bh+10);y-=10;const top=y;
        group.forEach((p,k)=>{const x=M.l+k*(bw+gap),by=top-bh;
          page.drawRectangle({x,y:by,width:bw,height:bh,borderColor:RULE,borderWidth:0.9});
          draw(p.label,x+10,top-18,10.5,{bold:true});
          rowsOf(p).forEach((l,li)=>draw(l,x+10,top-38-li*lineH,size));
          // 서명 자리: 상자 아래쪽 오른편. "(서명)" 글자 위에 서명 그림이 들어간다.
          const sw=Math.min(130,bw-24),sh=34,sx=x+bw-sw-10,sy=by+8;
          page.drawLine({start:{x:sx,y:sy+4},end:{x:sx+sw,y:sy+4},thickness:0.6,color:RULE});
          draw('(서명)',sx+sw-width('(서명)',9),sy+8,9,{color:SOFT});
          const who=signerOf(p.key);
          if(who!=null)fields.push({signer:who,page:doc.getPageCount()-1,x:(sx)/PAGE.w,y:(PAGE.h-(sy+sh+6))/PAGE.h,w:sw/PAGE.w,h:(sh+2)/PAGE.h});
        });
        y=top-bh;}
    }
  }
  const total=doc.getPageCount();
  doc.getPages().forEach((p,i)=>{const s=`- ${i+1} / ${total} -`;p.drawText(s,{x:(PAGE.w-font.widthOfTextAtSize(s,8))/2,y:34,size:8,font,color:SOFT});});
  doc.setTitle(title);doc.setCreator('IEUM 계약서 서식');doc.setProducer('IEUM');
  const r4=n=>Math.round(n*10000)/10000;
  return {bytes:await doc.save(),pages:total,missing,fields:fields.map(f=>({signer:f.signer,page:f.page,x:r4(f.x),y:r4(f.y),w:r4(f.w),h:r4(f.h)}))};
}
