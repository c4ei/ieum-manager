// .env 의 텔레그램 공개 링크가 있으면 커뮤니티 칸에 연결한다.
(async()=>{
  try{
    const r=await fetch('/api/community',{cache:'no-store'});if(!r.ok)return;
    const d=await r.json();
    for(const [id,url] of [['tg-channel',d.telegramChannel],['tg-group',d.telegramGroup]]){
      const el=document.getElementById(id);if(!el||!url)continue;
      const a=document.createElement('a');a.href=url;a.rel='noopener';a.target='_blank';a.textContent='텔레그램에서 열기';
      el.replaceChildren(a);
    }
  }catch{}
})();
