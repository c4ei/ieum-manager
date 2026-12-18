// 공증 API 화면 탭(1.0.0.87): 요금제·내 계정·결제·파일 공증·양자 위험·계약 검토·API 문서를 탭으로 나눠요.
(()=>{
  const $=id=>document.getElementById(id);
  const tabs=[...document.querySelectorAll('.pa-tab')];
  if(!tabs.length)return;
  const names=tabs.map(t=>t.dataset.tab);
  let current='',chosen=false,pending='';

  function activate(name,{focus=false,push=true,scroll=false}={}){
    if(!names.includes(name))name='overview';
    current=name;
    for(const t of tabs){const on=t.dataset.tab===name;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;t.classList.toggle('on',on);if(on&&focus)t.focus();}
    for(const p of document.querySelectorAll('.pa-panel'))p.hidden=p.dataset.panel!==name;
    tabs.find(t=>t.dataset.tab===name)?.scrollIntoView({block:'nearest',inline:'center'});
    if(push&&location.hash!==`#${name}`)history.replaceState(null,'',`${location.pathname}${location.search}#${name}`);
    if(scroll){const bar=document.querySelector('.pa-tabs');const top=bar.getBoundingClientRect().top+scrollY-(document.querySelector('.site-bar')?.offsetHeight||0);if(scrollY>top)scrollTo({top,behavior:'smooth'});}
  }
  // 탭 이름이나 그 안의 요소 id로 탭을 열어요(#review-card, #qwatch-card 같은 옛 링크도 그대로 돼요).
  function open(target,opt){
    if(names.includes(target)){activate(target,opt);return target;}
    const node=$(target),panel=node?.closest('.pa-panel');
    if(panel){activate(panel.dataset.panel,{push:false,...opt});return panel.dataset.panel;}
    return '';
  }
  window.ieumProofTab=id=>{chosen=true;open(id,{push:true});};

  tabs.forEach((t,i)=>{
    t.addEventListener('click',()=>{chosen=true;activate(t.dataset.tab,{scroll:true});});
    t.addEventListener('keydown',e=>{
      const k={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];
      if(k==null)return;e.preventDefault();chosen=true;activate(names[(k+tabs.length)%tabs.length],{focus:true});
    });
  });
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-go]');if(!a)return;
    e.preventDefault();chosen=true;activate(a.dataset.go,{scroll:true});
    document.querySelector('.pa-tabs')?.scrollIntoView({behavior:'smooth',block:'start'});
  });

  // 처음 열 때: 주소의 #이 가리키는 탭, 없으면 요금제
  const fromHash=()=>{const h=decodeURIComponent(location.hash.slice(1));if(!h)return '';const p=open(h,{push:false});if(p){chosen=true;pending=h;}return p;};
  if(!fromHash())activate('overview',{push:false});
  addEventListener('hashchange',fromHash);

  // 로그인 전에는 로그인이 필요한 탭에 안내를 보여 줘요.
  const login=$('login'),account=$('account'),link=$('login-link');
  function gates(){
    const out=login&&!login.hidden;
    // 주소의 #으로 들어왔으면 로그인 여부를 안 뒤(화면이 다 그려진 뒤)에 그 자리로 옮겨 가요.
    if(pending&&(out||(account&&!account.hidden))){const h=pending;pending='';setTimeout(()=>{const n=names.includes(h)?null:$(h);(n&&!n.hidden?n:document.querySelector('.pa-tabs'))?.scrollIntoView({block:'start'});document.querySelector('.pa-tab.on')?.scrollIntoView({block:'nearest',inline:'center'});},60);}
    for(const g of document.querySelectorAll('.pa-gate')){g.hidden=!out;const a=g.querySelector('a');if(a&&link)a.href=link.href;}
    document.body.classList.toggle('pa-signed-in',!!account&&!account.hidden);
    // 로그인했고 아직 탭을 고르지 않았으면 내 계정을 먼저 보여 줘요.
    if(account&&!account.hidden&&!chosen&&current==='overview'){chosen=true;activate('account',{push:false});}
  }
  // 남은 건수를 내 계정 탭 옆에 작게 보여 줘요.
  const remaining=$('remaining'),badge=document.createElement('span');
  badge.className='pa-badge';badge.setAttribute('data-no-i18n','');badge.hidden=true;$('tab-account')?.append(badge);
  function count(){const v=(remaining?.textContent||'').trim();badge.hidden=!v||v==='-'||!account||account.hidden;badge.textContent=v;}
  const watch=new MutationObserver(()=>{gates();count();});
  for(const n of [login,account,link])if(n)watch.observe(n,{attributes:true,attributeFilter:['hidden','href']});
  if(remaining)watch.observe(remaining,{childList:true,characterData:true,subtree:true});
  gates();count();

  // API 문서: 목차와 코드 복사 버튼
  const toc=$('pa-toc');
  if(toc){
    for(const h of document.querySelectorAll('.pa-docs h3[id]')){
      const a=document.createElement('a');a.href=`#${h.id}`;a.textContent=h.textContent;
      a.addEventListener('click',e=>{e.preventDefault();h.scrollIntoView({behavior:'smooth',block:'start'});});
      toc.append(a);
    }
  }
  for(const pre of document.querySelectorAll('.pa-docs pre')){
    const b=document.createElement('button');b.type='button';b.className='ghost small pa-copy';b.textContent='복사';
    b.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(pre.querySelector('code')?.textContent||pre.textContent);b.textContent='복사됨';}
      catch{b.textContent='복사하지 못했어요. 직접 선택해 주세요.';}
      setTimeout(()=>{b.textContent='복사';},1800);
    });
    pre.classList.add('pa-pre');pre.append(b);
  }

  // 탭 막대가 사이트 막대 바로 아래에 붙도록
  const fit=()=>document.documentElement.style.setProperty('--pa-top',`${document.querySelector('.site-bar')?.offsetHeight||0}px`);
  fit();addEventListener('resize',fit);
})();
