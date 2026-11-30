// 상단 바: "이전"은 이 사이트에서 왔으면 뒤로 가기, 아니면 상위 페이지로. 전체 메뉴는 바깥 클릭·Esc로 닫는다.
(()=>{
  const back=document.querySelector('.site-bar [data-back]');
  if(back){
    let fromHere=false;try{fromHere=Boolean(document.referrer)&&new URL(document.referrer).origin===location.origin;}catch{}
    if(fromHere&&history.length>1)back.addEventListener('click',e=>{e.preventDefault();history.back();});
  }
  const menu=document.querySelector('.site-menu');if(!menu)return;
  const here=location.pathname.replace(/\/$/,'')||'/';
  for(const a of menu.querySelectorAll('a')){const p=new URL(a.href).pathname.replace(/\/$/,'')||'/';if(p===here&&!a.hash)a.setAttribute('aria-current','page');}
  document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}});
})();
