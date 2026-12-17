// 계약·증거 보관 공통(1.0.0.78): 파일 지문은 브라우저에서만 계산하고 서버로는 지문만 보낸다.
export const $=id=>document.getElementById(id);
export const say=(id,t)=>{$(id).textContent=t;};
export const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(k=>k!=null&&k!==false));return n;};
export const when=iso=>iso?new Date(iso).toLocaleString(window.ieumLocale||'ko-KR'):'-';
export const short=h=>h?`${h.slice(0,10)}…${h.slice(-8)}`:'';
export const MAX_FILE=300*1024*1024;
export async function sha256File(file){
  if(file.size>MAX_FILE)throw new Error('300MB보다 큰 파일은 지문을 만들 수 없어요.');
  const d=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
  return '0x'+[...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function api(path,options={}){
  const r=await fetch(path,{credentials:'same-origin',...options,headers:{'content-type':'application/json',...(options.headers||{})}});
  const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(d.error||'요청에 실패했어요.');e.status=r.status;throw e;}return d;
}
export const loginUrl=()=>`https://aah.name/auth/login?returnUrl=${encodeURIComponent(location.href)}`;
// 내려받기(1.0.0.84): 휴대폰·앱 안 브라우저에서 download 속성이 막히는 경우가 많아, 바로 여는 링크와 안내를 함께 보여 준다.
export const inAppBrowser=()=>/KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|Barcelona|Threads|DaumApps|everytimeApp|BAND\//i.test(navigator.userAgent);
export function saveBlob(blob,name,box){
  const url=URL.createObjectURL(blob),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30*60_000);
  if(box)box.replaceChildren(el('span',{className:'dl-note'},
    inAppBrowser()?'앱 안 브라우저(카카오톡·스레드 등)에서는 내려받기가 막힐 수 있어요. 오른쪽 위 메뉴에서 "다른 브라우저로 열기"를 누르거나, ':'내려받기가 시작되지 않으면 ',
    el('a',{href:url,target:'_blank',rel:'noopener',className:'dl-open',textContent:'PDF 열기'}),inAppBrowser()?'를 눌러 보세요.':'를 눌러 새 창에서 열고 공유·저장하세요.'));
  return url;
}
