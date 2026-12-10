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
select(localStorage.getItem(key)||((navigator.language||'').toLowerCase().startsWith('ko')?'ko':'en'));
