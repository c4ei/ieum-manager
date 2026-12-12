const key='ieum-whitepaper-language';
const buttons=[...document.querySelectorAll('[data-language]')];
const documents=[...document.querySelectorAll('[data-document]')];
function select(language){
  const next=language==='en'?'en':'ko';
  document.documentElement.lang=next;
  documents.forEach(document=>{document.hidden=document.dataset.document!==next});
  buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.language===next)));
  document.querySelectorAll('.wp-top nav a[href^="#"]').forEach(link=>{const base=link.dataset.anchor||(link.dataset.anchor=link.getAttribute('href').slice(1));link.setAttribute('href',`#${next==='en'?`${base}-en`:base}`)});
  localStorage.setItem(key,next);
}
buttons.forEach(button=>button.addEventListener('click',()=>select(button.dataset.language)));
// 백서는 한국어·영어판만 있어요. 사이트 언어가 한국어가 아니면 영어판을 기본으로 보여 줍니다.
const site=(()=>{try{return localStorage.getItem('ieum-language')}catch{return null}})()||((navigator.language||'').toLowerCase().slice(0,2));
select(localStorage.getItem(key)||(site==='ko'?'ko':'en'));
