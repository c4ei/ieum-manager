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
