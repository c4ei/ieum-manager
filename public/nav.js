// 사이드 메뉴: 지금 보는 페이지를 표시하고, 좁은 화면에서는 메뉴 버튼으로 펼친다.
(()=>{
  const nav=document.querySelector('aside nav');if(!nav)return;
  const here=location.pathname.replace(/\/$/,'')||'/';
  for(const a of nav.querySelectorAll('a')){
    const path=new URL(a.href,location.origin).pathname.replace(/\/$/,'')||'/';
    if(path===here&&!a.hash){a.classList.add('active');a.setAttribute('aria-current','page');}
  }
  const aside=nav.closest('aside'),btn=document.createElement('button');
  btn.type='button';btn.className='nav-toggle';btn.textContent='메뉴';btn.setAttribute('aria-expanded','false');
  btn.addEventListener('click',()=>{const open=aside.classList.toggle('open');btn.setAttribute('aria-expanded',String(open));btn.textContent=open?'닫기':'메뉴';});
  aside.querySelector('.brand')?.after(btn);
  nav.querySelector('.active')?.scrollIntoView({block:'nearest'});
})();
