// 서명 완료 PDF(1.0.0.82): 가진 계약서 파일에 서명 그림을 정한 자리에 넣고, 끝에 서명 확인서 쪽을 붙인다.
// 모두 이 브라우저 안에서 만들고 서버로 보내지 않는다.
import {PDFDocument,degrees} from '/vendor/pdf-lib.min.js';
import {docKind} from './doc-view.js?v=10084';

const A4={w:595.28,h:841.89};
const dataBytes=u=>Uint8Array.from(atob(String(u).split(',')[1]||''),c=>c.charCodeAt(0));
const when=iso=>iso?new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})+' (KST)':'-';
const loadImg=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('그림을 읽지 못했어요.'));i.src=src;});

// 화면에 보이는 방향(회전 반영)의 비율 자리 → PDF 좌표에 서명 그림을 세워서 그린다.
function drawField(page,img,f){
  const crop=page.getCropBox(),rot=((page.getRotation().angle%360)+360)%360,W=crop.width,H=crop.height;
  const dw=rot%180?H:W,dh=rot%180?W:H,bw=f.w*dw,bh=f.h*dh;
  const k=Math.min(bw/img.width,bh/img.height),w=img.width*k,h=img.height*k;
  const u=f.x*dw+(bw-w)/2,v=f.y*dh+(bh-h)/2,cx=crop.x,cy=crop.y;
  const at={0:[cx+u,cy+H-v-h,0],90:[cx+v+h,cy+u,90],180:[cx+W-u,cy+v+h,180],270:[cx+W-v-h,cy+H-u,270]}[rot]||[cx+u,cy+H-v-h,0];
  page.drawImage(img,{x:at[0],y:at[1],width:w,height:h,rotate:degrees(at[2])});
}

function wrap(g,text,width){
  const out=[];let line='';
  for(const ch of String(text)){if(g.measureText(line+ch).width>width&&line){out.push(line);line=ch;}else line+=ch;}
  if(line)out.push(line);return out;
}
// 서명 확인서 한 쪽을 그린다(A4, 150dpi). 글꼴은 기기 글꼴을 쓰고 그림으로 넣는다.
async function certificatePage(c){
  const S=150/72,cv=document.createElement('canvas');cv.width=Math.round(A4.w*S);cv.height=Math.round(A4.h*S);
  const g=cv.getContext('2d'),X=96,R=cv.width-96,serif='"Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif',sans='"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif',mono='ui-monospace,Menlo,Consolas,monospace';
  g.fillStyle='#fbf8f1';g.fillRect(0,0,cv.width,cv.height);
  g.strokeStyle='#d9cdb3';g.lineWidth=2;g.strokeRect(40,40,cv.width-80,cv.height-80);
  g.textAlign='center';g.fillStyle='#a8834a';g.font=`600 20px ${sans}`;g.fillText('IEUM  ·  전자 계약 서명 확인서',cv.width/2,128);
  // 제목: 한 줄에 들어가면 40px에서 28px까지 줄이고, 그래도 길면 32px로 두 줄(가운데 정렬), 넘치면 줄임표.
  g.fillStyle='#1d1b17';let y=188,size=40;
  while(size>28){g.font=`700 ${size}px ${serif}`;if(g.measureText(c.title).width<=R-X)break;size-=2;}
  g.font=`700 ${size}px ${serif}`;let lines=[c.title];
  if(g.measureText(c.title).width>R-X){size=32;g.font=`700 ${size}px ${serif}`;lines=wrap(g,c.title,R-X);
    if(lines.length>2){let l2=lines.slice(1).join('');while(l2&&g.measureText(l2+'…').width>R-X)l2=l2.slice(0,-1);lines=[lines[0],l2+'…'];}}
  for(const l of lines){g.fillText(l,cv.width/2,y);y+=Math.round(size*1.3);}
  y+=52-Math.round(size*1.3);
  g.fillStyle='#1d1b17';g.fillRect(X,y-8,R-X,3);g.fillRect(X,y,R-X,1.2);y+=50;
  g.textAlign='left';g.font=`700 26px ${serif}`;g.fillText('서명',X,y);y+=24;
  const cols=c.signers.length>2?3:2,gap=22,bw=(R-X-gap*(cols-1))/cols,bh=230;
  for(let i=0;i<c.signers.length;i++){
    const s=c.signers[i],bx=X+(i%cols)*(bw+gap),by=y+Math.floor(i/cols)*(bh+gap);
    g.fillStyle='#ffffff';g.fillRect(bx,by,bw,bh);g.strokeStyle='#d9cdb3';g.lineWidth=1.5;g.strokeRect(bx,by,bw,bh);
    if(s.signature){const im=await loadImg(s.signature),k=Math.min((bw-40)/im.width,110/im.height,s.mark==='seal'?0.55:1.5);g.drawImage(im,bx+(bw-im.width*k)/2,by+18+(110-im.height*k)/2,im.width*k,im.height*k);}
    g.strokeStyle='#c9bea8';g.beginPath();g.moveTo(bx+18,by+140);g.lineTo(bx+bw-18,by+140);g.stroke();
    g.fillStyle='#1d1b17';g.font=`700 24px ${serif}`;g.fillText(s.name,bx+18,by+172);
    g.fillStyle='#6b645a';g.font=`17px ${sans}`;g.fillText(`${s.creator?'요청한 분':'서명한 분'} · ${s.email||''}`.slice(0,40),bx+18,by+198);g.fillText(when(s.signedAt),bx+18,by+220);
  }
  y+=Math.ceil(c.signers.length/cols)*(bh+gap)+34;
  g.fillStyle='#1d1b17';g.font=`700 26px ${serif}`;g.fillText('기록',X,y);y+=16;
  const chain=c.chain?`${c.chain.status==='confirmed'?'기록 완료':'기록 중'}${c.chain.txHash?` · 거래 ${c.chain.txHash}`:''}`:'기록 준비 중';
  const rows=[['계약 이름',c.title,sans],['계약서 파일',c.docName||'-',sans],['계약서 지문 (SHA-256)',c.docHash,mono],['서명 기록 지문',c.manifestHash||'-',mono],
    ['서명 완료',when(c.completedAt),sans],['이음체인 기록',chain,mono],['문서 번호',c.publicId,mono],['증명서',c.certUrl||'',mono]];
  const kw=250,vw=R-X-kw-200;
  for(const [k,v,font] of rows){
    g.font=`18px ${font}`;const lines=wrap(g,v,vw);const h=Math.max(1,lines.length)*26+16;
    g.strokeStyle='#e4dccb';g.beginPath();g.moveTo(X,y+h);g.lineTo(R-200,y+h);g.stroke();
    g.fillStyle='#6b645a';g.font=`18px ${sans}`;g.fillText(k,X,y+30);
    g.fillStyle='#1d1b17';g.font=`18px ${font}`;lines.forEach((l,i)=>g.fillText(l,X+kw,y+30+i*26));y+=h;
  }
  if(c.qr){const q=await loadImg(c.qr);const qs=170,qy=y-qs-40;g.drawImage(q,R-qs,Math.max(qy,y-300),qs,qs);g.fillStyle='#6b645a';g.font=`15px ${sans}`;g.textAlign='center';g.fillText('증명서 확인',R-qs/2,Math.max(qy,y-300)+qs+20);g.textAlign='left';}
  y+=46;g.fillStyle='#3d382f';g.font=`19px ${serif}`;
  for(const l of wrap(g,'이 확인서는 위 지문(SHA-256)을 가진 계약서 파일에 위 분들이 서명했다는 기록입니다. 원본 계약서 파일의 지문과 증명서 주소의 기록을 비교해 진위를 확인할 수 있습니다.',R-X)){g.fillText(l,X,y);y+=30;}
  y+=8;g.fillStyle='#8a8275';g.font=`16px ${sans}`;
  for(const l of wrap(g,'이음 계약은 블록체인 존재 증명(타임스탬프)이며, 공증인법에 따른 공증(공증인의 인증·공정증서)을 대신하지 않습니다.',R-X)){g.fillText(l,X,y);y+=24;}
  g.textAlign='center';g.fillText(`IEUM · iem.aah.name · 만든 시각 ${when(new Date().toISOString())}`,cv.width/2,cv.height-70);
  return new Promise(ok=>cv.toBlob(b=>b.arrayBuffer().then(a=>ok(new Uint8Array(a))),'image/png'));
}

// 사진을 A4 쪽 하나에 맞춰 넣는다(화면에 보이는 비율 그대로).
async function imageDoc(pdf,file){
  const bmp=await createImageBitmap(file),cv=document.createElement('canvas');cv.width=bmp.width;cv.height=bmp.height;cv.getContext('2d').drawImage(bmp,0,0);
  const jpg=await pdf.embedJpg(await new Promise(ok=>cv.toBlob(b=>b.arrayBuffer().then(a=>ok(new Uint8Array(a))),'image/jpeg',0.92)));
  const k=Math.min(A4.w/bmp.width,A4.h/bmp.height),w=bmp.width*k,h=bmp.height*k,page=pdf.addPage([w,h]);
  page.drawImage(jpg,{x:0,y:0,width:w,height:h});
}

export async function buildSignedPdf(file,c){
  const kind=docKind(file);let pdf;
  if(kind==='pdf'){
    try{pdf=await PDFDocument.load(await file.arrayBuffer(),{ignoreEncryption:true,updateMetadata:false});}
    catch{throw new Error('이 PDF를 열지 못했어요. 암호가 걸려 있으면 풀고 저장한 파일로는 지문이 달라져요.');}
  }else{pdf=await PDFDocument.create();if(kind==='image')await imageDoc(pdf,file);}
  const pages=pdf.getPages(),imgs=new Map();
  for(const s of c.signers)if(s.signature)imgs.set(c.signers.indexOf(s),await pdf.embedPng(dataBytes(s.signature)));
  // 서명 칸 순번(0=만든 사람)은 서명자 목록 순서와 같다.
  for(const f of c.fields||[]){const img=imgs.get(f.signer),page=pages[f.page];if(img&&page)drawField(page,img,f);}
  const cert=await pdf.embedPng(await certificatePage(c)),cp=pdf.addPage([A4.w,A4.h]);cp.drawImage(cert,{x:0,y:0,width:A4.w,height:A4.h});
  pdf.setTitle(`${c.title} (서명 완료)`);pdf.setSubject(`IEUM contract ${c.publicId}`);pdf.setKeywords([c.docHash,c.manifestHash||'',c.publicId]);
  pdf.setProducer('IEUM');pdf.setCreator('IEUM 계약·서명');pdf.setModificationDate(new Date());
  const bytes=await pdf.save();
  return {blob:new Blob([bytes],{type:'application/pdf'}),name:`${String(c.docName||c.title).replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_').slice(0,80)}-signed.pdf`,
    pages:pdf.getPageCount(),originalPages:kind==='pdf'?pages.length:kind==='image'?1:0};
}
