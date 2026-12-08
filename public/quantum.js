// 코드 복사 버튼, 운영체제 탭, GitHub 최신 릴리스 태그(실패하면 링크만 둔다)
(()=>{
  const ko=document.documentElement.lang!=='en';
  for(const box of document.querySelectorAll('.q-code')){
    const b=document.createElement('button');b.type='button';b.className='q-copy';b.textContent=ko?'복사':'Copy';
    b.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(box.querySelector('code').textContent);b.textContent=ko?'복사됨':'Copied';}
      catch{b.textContent=ko?'직접 선택해 복사':'Select to copy';}
      setTimeout(()=>{b.textContent=ko?'복사':'Copy';},1600);
    });
    box.appendChild(b);
  }
  const tabs=[...document.querySelectorAll('.q-tabs [role="tab"]')];
  const show=tab=>{for(const t of tabs){const on=t===tab;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;document.getElementById(t.getAttribute('aria-controls')).hidden=!on;}};
  tabs.forEach((t,i)=>{t.addEventListener('click',()=>show(t));t.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const n=tabs[(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];show(n);n.focus();}});});
  if(tabs.length&&/windows/i.test(navigator.userAgent))show(tabs.find(t=>/windows/i.test(t.textContent))||tabs[0]);
  if(!document.getElementById('repo-cards'))return;
  fetch('/api/dev/releases').then(r=>r.ok?r.json():null).then(data=>{
    for(const card of document.querySelectorAll('[data-repo]')){
      const info=data?.[card.dataset.repo],tag=card.querySelector('[data-tag]');
      if(!info?.tag||!tag)continue;
      tag.textContent=info.tag;if(info.url)tag.href=info.url;
    }
  }).catch(()=>{});
})();
