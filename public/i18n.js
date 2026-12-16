// 다국어: 한국어 원문을 화면에서 찾아 /i18n/<언어>.js 사전으로 바꿉니다. 숫자·해시·주소는 {n} 자리로 맞춰 그대로 옮깁니다.
(()=>{
const LANGS=[['ko','한국어','ko-KR'],['en','English','en-US'],['ja','日本語','ja-JP'],['zh','中文','zh-CN'],['ru','Русский','ru-RU']];
const key='ieum-language',codes=LANGS.map(l=>l[0]);
const store={get:()=>{try{return localStorage.getItem(key)}catch{return null}},set:v=>{try{localStorage.setItem(key,v)}catch{}}};
const fromQuery=new URLSearchParams(location.search).get('lang');
if(codes.includes(fromQuery))store.set(fromQuery);
// 저장된 선택이 없으면 브라우저 선호 언어 목록에서 처음 맞는 언어를 고릅니다(없으면 영어).
const browser=[...(navigator.languages||[]),navigator.language||''].map(l=>String(l).toLowerCase().slice(0,2)).find(l=>codes.includes(l));
const language=codes.includes(fromQuery)?fromQuery:codes.includes(store.get())?store.get():codes.includes(browser)?browser:'en';
const locale=LANGS.find(l=>l[0]===language)[2];
window.ieumLanguage=language;window.ieumLocale=locale;
// /en·/ja·/zh 양자 안내는 언어가 정해진 페이지라 html lang 과 본문을 바꾸지 않습니다.
const fixed=location.pathname.match(/^\/(en|ja|zh)\//)?.[1];
if(!fixed)document.documentElement.lang=language;

// 한국어 날짜 표기를 고른 언어로 바꿉니다(ko-KR을 직접 넘기는 코드가 많아서).
if(language!=='ko')for(const name of ['toLocaleString','toLocaleDateString','toLocaleTimeString']){const original=Date.prototype[name];Date.prototype[name]=function(locales,options){return original.call(this,locales==='ko-KR'||locales==='ko'?locale:locales,options)}}

// 숫자·주소 정규화. 사전 키를 만들 때와 같은 규칙이어야 합니다.
const NUM=/ieum1[02-9ac-hj-np-z]{20,}|(?:0x)?[0-9a-fA-F]*\d[0-9a-fA-F]*(?:[.,]\d+)*/g;
const HANGUL=/[가-힣]/;
let dict=null,slotList=null;
// {s}가 든 키는 자리 안이 글자든 숫자든 맞춰 봅니다(이름·주소·오류 문구가 끼는 문장).
function slots(){if(slotList)return slotList;slotList=Object.keys(dict).filter(k=>k.includes('{s}')).map(k=>[new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{s\}/g,'(.+?)').replace(/\{n\}/g,'(.+?)')+'$'),dict[k]]);return slotList}
function translate(value){
  if(!dict||!value||!HANGUL.test(value))return value;
  const text=value.replace(/\s+/g,' ').trim();
  let hit=dict[text];
  if(hit===undefined&&/\d/.test(text)){const nums=text.match(NUM)||[];const tpl=dict[text.replace(NUM,'{n}')];if(tpl!==undefined){let i=0;hit=tpl.replace(/\{n\}/g,()=>nums[i++]??'')}}
  if(hit===undefined){for(const [re,out] of slots()){const m=text.match(re);if(m){let i=1;hit=out.replace(/\{s\}/g,()=>translate(m[i++]??''));break}}}
  if(hit===undefined)return value;
  const lead=value.match(/^\s*/)[0],trail=value.match(/\s*$/)[0];
  return lead+hit+trail;
}
const ATTRS=['placeholder','aria-label','title','alt'];
const SKIP='script,style,code,pre,textarea,[data-no-i18n]';
// 한국어 조사는 앞 단어에 붙지만 영어·러시아어는 띄어 써야 해서, 앞에 요소가 붙어 있으면 한 칸 띄웁니다.
const SPACED=language==='en'||language==='ru';
function translateText(node){
  const before=node.textContent,next=translate(before);if(next===before)return;
  node.textContent=SPACED&&node.previousSibling?.nodeType===1&&!/^\s/.test(next)&&/^[\p{L}\p{N}(«"]/u.test(next)&&!/\s$/.test(node.previousSibling.textContent||'')?' '+next:next;
}
// 문장 안에 링크·굵은 글씨가 끼면 조각마다 옮기면 어순이 깨져요. 문장 전체를 ⟦A⟧ 자리표가 든 키로 찾아 다시 짜 맞춥니다.
const INLINE=/^(B|STRONG|A|EM|I|CODE|SPAN|SMALL|U|MARK|KBD)$/,MARKS='ABCDEFGHIJ';
function translateSentence(el){
  if(!el||el.nodeType!==1||el.closest(SKIP))return false;
  const kids=[...el.childNodes];if(kids.some(n=>n.nodeType===1&&!INLINE.test(n.tagName)&&n.tagName!=='BR'))return false;
  const inline=kids.filter(n=>n.nodeType===1&&INLINE.test(n.tagName));if(!inline.length||!kids.some(n=>n.nodeType===3&&HANGUL.test(n.textContent)))return false;
  let i=0;const raw=kids.map(n=>n.nodeType===3?n.textContent:n.tagName==='BR'?' ':`⟦${MARKS[i++]}⟧`).join('').replace(/\s+/g,' ').trim();
  const nums=raw.match(NUM)||[];const out=dict[raw.replace(NUM,'{n}')];if(out===undefined)return false;
  let k=0;const filled=out.replace(/\{n\}/g,()=>nums[k++]??'');
  const nodes=[];for(const part of filled.split(/(⟦[A-J]⟧)/)){if(!part)continue;const m=part.match(/^⟦([A-J])⟧$/);nodes.push(m?inline[MARKS.indexOf(m[1])]:document.createTextNode(part))}
  el.replaceChildren(...nodes.filter(Boolean));return true;
}
function translateTree(root){
  if(!dict||!root)return;
  if(root.nodeType===1&&!root.closest?.(SKIP)){const parents=new Set();const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let t;while(t=w.nextNode())if(HANGUL.test(t.textContent)&&t.parentElement)parents.add(t.parentElement);parents.forEach(translateSentence)}
  else if(root.nodeType===3&&root.parentElement&&translateSentence(root.parentElement))return;
  if(root.nodeType===3){const p=root.parentElement;if(p&&!p.closest(SKIP))translateText(root);return}
  if(root.nodeType!==1||root.closest?.(SKIP))return;
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
  while(node=walk.nextNode()){if(node.parentElement?.closest(SKIP))continue;translateText(node)}
  const elements=[root,...root.querySelectorAll('*')];
  for(const el of elements){for(const name of ATTRS){const v=el.getAttribute?.(name);if(v&&HANGUL.test(v)){const next=translate(v);if(next!==v)el.setAttribute(name,next)}}
    if(el.tagName==='INPUT'&&/^(button|submit)$/i.test(el.type)&&HANGUL.test(el.value))el.value=translate(el.value)}
}
function translateHead(){
  if(HANGUL.test(document.title)){const next=translate(document.title);if(next!==document.title)document.title=next}
  document.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"]').forEach(m=>{const v=m.getAttribute('content'),next=v&&translate(v);if(next&&next!==v)m.setAttribute('content',next)});
}
const qPath=l=>l==='ko'?'/quantum':`/${l==='ru'?'en':l}/quantum`;
function switcher(){
  if(document.querySelector('.global-language'))return;
  const label=document.createElement('label');label.className='global-language';label.setAttribute('aria-label','Language');
  const select=document.createElement('select');select.setAttribute('data-no-i18n','');
  for(const [code,name] of LANGS){const option=document.createElement('option');option.value=code;option.textContent=name;select.append(option)}
  select.value=fixed||language;
  select.onchange=()=>{store.set(select.value);try{localStorage.removeItem('ieum-whitepaper-language')}catch{}const url=new URL(location.href),q=url.pathname.match(/^\/(?:(?:en|ja|zh)\/)?quantum(\/check)?$/);if(q)url.pathname=qPath(select.value)+(q[1]||'');if(url.searchParams.has('lang'))url.searchParams.set('lang',select.value);location.href=url.toString()};
  label.append(select);document.body.append(label);
}
function brand(){const el=document.querySelector('.brand');if(!el||el.tagName==='A')return;el.tabIndex=0;el.setAttribute('role','link');el.onclick=()=>location.href='/';el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();location.href='/'}}}
function mount(){
  if(!document.head.querySelector('link[href^="/i18n/i18n.css"]')){const css=document.createElement('link');css.rel='stylesheet';css.href='/i18n/i18n.css?v=10067';document.head.append(css)}
  brand();switcher();
  if(language==='ko'||fixed)return;
  // 양자 안내·확인기는 언어별 페이지로 보냅니다(러시아어는 영어판).
  if(location.pathname==='/quantum'){location.replace(qPath(language));return}
  if(location.pathname==='/quantum/check'){location.replace(qPath(language)+'/check'+location.search);return}
  document.documentElement.classList.add('i18n-pending');
  const done=()=>document.documentElement.classList.remove('i18n-pending');
  const timer=setTimeout(done,2500);
  const s=document.createElement('script');s.src=`/i18n/${language}.js?v=10067`;
  s.onload=()=>{dict=window.IEUM_I18N||{};translateHead();translateTree(document.body);clearTimeout(timer);done();
    new MutationObserver(list=>{for(const m of list){if(m.type==='characterData')translateTree(m.target);else if(m.type==='attributes')translateTree(m.target);else m.addedNodes.forEach(translateTree)}if(HANGUL.test(document.title))translateHead()}).observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS})};
  s.onerror=done;document.head.append(s);
}
window.ieumT=value=>translate(String(value??''));
// 확인·알림 창 문구도 바꿉니다.
if(language!=='ko')for(const name of ['alert','confirm','prompt']){const original=window[name];if(typeof original==='function')window[name]=function(message,...rest){return original.call(window,translate(String(message??'')),...rest)}}
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',mount):mount();
})();
