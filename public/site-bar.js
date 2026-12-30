// 상단 바: "이전"은 이 사이트에서 왔으면 뒤로 가기, 아니면 상위 페이지로. 전체 메뉴는 바깥 클릭·Esc로 닫는다.
(()=>{
  const back=document.querySelector('.site-bar [data-back]');
  if(back){
    let fromHere=false;try{fromHere=Boolean(document.referrer)&&new URL(document.referrer).origin===location.origin;}catch{}
    if(fromHere&&history.length>1)back.addEventListener('click',e=>{e.preventDefault();history.back();});
  }
  const menu=document.querySelector('.site-menu');if(!menu)return;
  // 노드·확장·정책 링크는 모든 페이지 메뉴에 여기서 한 번에 붙인다.
  const panel=menu.querySelector('.site-menu-panel');
  if(panel&&!panel.querySelector('a[href="/privacy"]')){
    const g=document.createElement('div');g.className='site-menu-group';
    const t=document.createElement('p');t.textContent='노드 · 확장 · 정책';g.append(t);
    for(const [href,text,ext] of [['/node','내 노드 켜기'],['https://github.com/c4ei/ieum-extension','이음 지갑 크롬 확장',1],['/privacy','개인정보처리방침'],['/terms','이용약관']]){
      const a=document.createElement('a');a.href=href;a.textContent=text;if(ext){a.target='_blank';a.rel='noopener';}g.append(a);
    }
    panel.append(g);
  }
  const here=location.pathname.replace(/\/$/,'')||'/';
  for(const a of menu.querySelectorAll('a')){const p=new URL(a.href).pathname.replace(/\/$/,'')||'/';if(p===here&&!a.hash)a.setAttribute('aria-current','page');}
  document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}});
})();
