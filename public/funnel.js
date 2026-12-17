// 사용 흐름 측정(1.0.0.68): 방문·확인·로그인·일괄 확인·주문 단계를 출처별로 셉니다.
// 저장하는 것은 이 브라우저의 임의 번호(개인정보 아님)와 처음 들어온 출처뿐이고, 서버에는 하루 개수만 남습니다.
(()=>{
  const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch{return null;}};
  let vid=store('ieum-vid');
  if(!vid||!/^[A-Za-z0-9_-]{16,64}$/.test(vid)){const b=new Uint8Array(18);crypto.getRandomValues(b);vid=btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');store('ieum-vid',vid);}
  // 출처: utm_source가 있으면 그것, 없으면 들어온 사이트. 처음 들어온 출처를 30일 동안 유지합니다(같은 사이트 안 이동은 무시).
  const fromRef=()=>{let h='';try{h=new URL(document.referrer).hostname.toLowerCase();}catch{}
    if(!h||h===location.hostname)return '';
    if(/(^|\.)threads\.(net|com)$/.test(h))return 'threads';
    if(h==='aah.name'||h.endsWith('.aah.name'))return 'aah.name';
    if(/(^|\.)(google|bing|naver|daum|duckduckgo|yandex|baidu)\./.test(h))return 'search';
    if(/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h))return 'x';
    if(/(^|\.)(facebook|instagram)\.com$/.test(h))return 'meta';
    if(/(^|\.)github\.com$/.test(h))return 'github';
    return h.replace(/^www\./,'').slice(0,32);};
  const utm=(new URLSearchParams(location.search).get('utm_source')||'').toLowerCase().replace(/[^a-z0-9_.-]/g,'').slice(0,32);
  let saved=null;try{saved=JSON.parse(store('ieum-src')||'null');}catch{}
  if(saved&&Date.now()-saved.at>30*86400_000)saved=null;
  const fresh=utm||fromRef();
  if(fresh&&(!saved||utm)){saved={s:fresh,at:Date.now()};store('ieum-src',JSON.stringify(saved));}
  const source=saved?.s||'direct';
  const path=location.pathname.replace(/\/$/,'')||'/';
  const page=path==='/'?'home':/\/quantum\/check$/.test(path)?'check':path==='/proof/api'?'api':path.startsWith('/contracts')||path.startsWith('/contract/')||path.startsWith('/sign/')?'contracts':path==='/vault'||path.startsWith('/vault/')?'vault':path.startsWith('/proof')?'proof':/^\/((en|ja|zh)\/)?quantum$/.test(path)?'quantum':path==='/join'?'join':path==='/wallet'?'wallet':path==='/start.html'?'start':path==='/explorer'?'explorer':path==='/whitepaper.html'?'whitepaper':'other';
  const sent=new Set();
  window.ieumFunnel=(e,once=false)=>{
    if(once){const k=`ieum-f-${e}`;try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');}catch{}}
    if(e==='view'&&sent.has(e))return;sent.add(e);
    try{fetch('/api/funnel',{method:'POST',keepalive:true,headers:{'content-type':'application/json'},body:JSON.stringify({e,v:vid,p:page,s:source})}).catch(()=>{});}catch{}
  };
  window.ieumFunnel('view');
})();
