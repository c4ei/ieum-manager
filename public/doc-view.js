// 계약서 미리보기(1.0.0.82): PDF는 pdf.js, 사진은 브라우저로 그린다. 파일은 이 기기 안에서만 읽는다.
let pdfjs=null;
async function lib(){
  if(!pdfjs){pdfjs=await import('/vendor/pdf.min.js');pdfjs.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.js';}
  return pdfjs;
}
export function docKind(file){
  if(!file)return null;
  const n=String(file.name||'').toLowerCase(),t=String(file.type||'');
  if(t==='application/pdf'||n.endsWith('.pdf'))return 'pdf';
  if(/^image\/(png|jpeg|webp|gif|bmp)$/.test(t)||/\.(png|jpe?g|webp|gif|bmp)$/.test(n))return 'image';
  return null;
}
// {kind,pages,size(i)->{w,h,rotate},render(i,canvas,cssWidth)->{w,h}}  (w·h는 화면에 보이는 방향의 크기)
export async function openDoc(file){
  const kind=docKind(file);if(!kind)return null;
  if(kind==='image'){
    const bmp=await createImageBitmap(file);
    return {kind,pages:1,size:()=>({w:bmp.width,h:bmp.height,rotate:0}),image:bmp,
      async render(i,canvas,cssWidth){const k=cssWidth/bmp.width,dpr=Math.min(2,window.devicePixelRatio||1);
        canvas.width=Math.round(bmp.width*k*dpr);canvas.height=Math.round(bmp.height*k*dpr);canvas.style.width=`${Math.round(bmp.width*k)}px`;canvas.style.height=`${Math.round(bmp.height*k)}px`;
        canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);return {w:bmp.width,h:bmp.height};}};
  }
  const {getDocument}=await lib();
  const doc=await getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableAutoFetch:true}).promise;
  const pages=[];const page=async i=>pages[i]||(pages[i]=await doc.getPage(i+1));
  let task=null;
  return {kind,pages:doc.numPages,
    async size(i){const p=await page(i),v=p.getViewport({scale:1});return {w:v.width,h:v.height,rotate:p.rotate};},
    async render(i,canvas,cssWidth){
      const p=await page(i),base=p.getViewport({scale:1}),dpr=Math.min(2,window.devicePixelRatio||1),v=p.getViewport({scale:cssWidth/base.width*dpr});
      canvas.width=Math.round(v.width);canvas.height=Math.round(v.height);canvas.style.width=`${Math.round(v.width/dpr)}px`;canvas.style.height=`${Math.round(v.height/dpr)}px`;
      try{task?.cancel();}catch{}
      task=p.render({canvasContext:canvas.getContext('2d'),viewport:v});
      try{await task.promise;}catch(e){if(e?.name!=='RenderingCancelledException')throw e;}
      return {w:base.width,h:base.height};
    }};
}
