// IEUM 전용 텔레그램 봇: 공지 채널 자동 글(릴리스·일일 리포트), 그룹 명령 응답, 관리자 장애 알림.
// 토큰은 서버 .env에서만 읽고 로그·응답에 절대 남기지 않는다. 수신은 롱폴링이라 외부에 열 경로가 없다.
import dns from 'node:dns';

const SITE='https://iem.aah.name';
const USERNAME_URL=/^https:\/\/t\.me\/([A-Za-z][A-Za-z0-9_]{3,31})\/?$/;
const TOKEN=/^\d{5,16}:[A-Za-z0-9_-]{30,64}$/;
const REPO=/^[A-Za-z0-9_-][\w.-]*\/[A-Za-z0-9_-][\w.-]*$/;

export const chatFromUrl=url=>{const m=USERNAME_URL.exec(String(url||'').trim());return m?`@${m[1]}`:null;};
export const escapeHtml=s=>String(s??'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const fmt=n=>Number.isFinite(Number(n))?Number(n).toLocaleString('en-US'):'-';
const bounded=(v,d,min,max)=>{const n=v===undefined||v===null||v===''?NaN:Number(v);return Number.isFinite(n)?Math.min(Math.max(Math.trunc(n),min),max):d;};

export function telegramConfig(env=process.env){
  const token=String(env.IEUM_TELEGRAM_BOT_TOKEN||'').trim();
  const apiBase=String(env.IEUM_TELEGRAM_API_BASE_URL||'').trim();
  return {
    enabled:TOKEN.test(token),token,
    channel:chatFromUrl(env.IEUM_TELEGRAM_CHANNEL_URL),
    group:chatFromUrl(env.IEUM_TELEGRAM_GROUP_URL),
    channelUrl:String(env.IEUM_TELEGRAM_CHANNEL_URL||'').trim()||null,
    groupUrl:String(env.IEUM_TELEGRAM_GROUP_URL||'').trim()||null,
    admins:String(env.IEUM_TELEGRAM_ADMIN_CHAT_IDS||'').split(',').map(s=>s.trim()).filter(s=>/^-?\d{1,20}$/.test(s)),
    apiBase:(/^https:\/\/\S+$/.test(apiBase)?apiBase:'https://api.telegram.org').replace(/\/+$/,''),
    timeoutMs:bounded(env.IEUM_TELEGRAM_HTTP_TIMEOUT_MS,8000,1000,60000),
    retries:bounded(env.IEUM_TELEGRAM_SEND_RETRIES,1,0,5),
    forceIpv4:env.IEUM_TELEGRAM_FORCE_IPV4!=='0',
    repos:String(env.IEUM_TELEGRAM_RELEASE_REPOS??'c4ei/ieum-chain,c4ei/ieum-wallet').split(',').map(s=>s.trim()).filter(s=>REPO.test(s)),
    dailyHourKst:bounded(env.IEUM_TELEGRAM_DAILY_HOUR_KST,9,0,23)
  };
}

export function kstClock(now=Date.now()){const d=new Date(now+9*3600_000);return {date:d.toISOString().slice(0,10),hour:d.getUTCHours()};}

export function releaseText(repo,release){
  const name=repo.split('/')[1],tag=release.tag_name;
  const title=release.name&&release.name!==tag?`\n${escapeHtml(release.name)}`:'';
  return `<b>[새 버전] ${escapeHtml(name)} ${escapeHtml(tag)}</b>${release.prerelease?' (미리보기)':''}${title}\n${escapeHtml(release.html_url)}`;
}

// 처음 보는 저장소는 기존 릴리스를 "이미 본 것"으로만 기록하고 올리지 않는다(첫 실행에 옛 공지가 쏟아지지 않게).
export function pickNewReleases(seen,releases){
  const list=(Array.isArray(releases)?releases:[]).filter(r=>r&&!r.draft&&typeof r.tag_name==='string');
  const tags=list.map(r=>r.tag_name);
  if(seen===null)return {post:[],seen:tags.slice(0,50)};
  const known=new Set(seen);
  const post=list.filter(r=>!known.has(r.tag_name)).reverse();
  return {post,seen:[...new Set([...tags,...seen])].slice(0,50)};
}

export function dailyText(date,snap,activity){
  const s=snap?.summary||{},d=snap?.diagnostics||{};
  const health=d.status==='ok'?'정상':d.status==='warning'?'주의':'점검 필요';
  return [`<b>[IEUM 일일 리포트] ${escapeHtml(date)}</b>`,
    `블록 높이 ${fmt(s.height)}`,
    `노드 ${fmt(s.onlineNodes)}/${fmt(s.totalNodes)} · ${health}`,
    snap?.chainVersion?`체인 버전 ${escapeHtml(snap.chainVersion)}`:null,
    activity?`최근 24시간 거래 ${fmt(activity.txs)}건 · 블록 ${fmt(activity.blocks)}개`:null,
    `탐색기 ${SITE}`].filter(Boolean).join('\n');
}

export function healthState(snap){
  const s=snap?.summary||{},d=snap?.diagnostics||{};
  if(!snap||!s.onlineNodes)return 'down';
  if(d.status==='critical')return 'critical';
  if(s.onlineNodes<s.totalNodes)return 'degraded';
  return 'ok';
}

// 같은 상태가 두 번 연속 보일 때만 바뀐 것으로 본다(일시적 RPC 지연으로 알림이 튀지 않게).
export function nextAlert(prev,snap){
  const seen=snap===null?'down':healthState(snap);
  const state={status:prev?.status||'ok',candidate:seen,count:prev?.candidate===seen?(prev.count||0)+1:1};
  if(seen===state.status||state.count<2)return {state,text:null};
  state.status=seen;
  const s=snap?.summary||{};
  const nodes=`노드 ${fmt(s.onlineNodes??0)}/${fmt(s.totalNodes??'-')}`;
  const reasons=(snap?.diagnostics?.nodes||[]).filter(n=>n.health!=='ok').map(n=>`- ${escapeHtml(n.name||n.id)}: ${escapeHtml(n.reason)}`).join('\n');
  const text={
    down:'<b>[장애] 모든 노드가 응답하지 않아요</b>',
    critical:`<b>[장애] 체인 상태 위험</b> · ${nodes}${reasons?`\n${reasons}`:''}`,
    degraded:`<b>[주의] 일부 노드 응답 없음</b> · ${nodes}${reasons?`\n${reasons}`:''}`,
    ok:`<b>[복구] 정상으로 돌아왔어요</b> · 높이 ${fmt(s.height)} · ${nodes}`
  }[seen];
  return {state,text:`${text}\n${SITE}`};
}

export function parseCommand(text,botUsername){
  const m=/^\/([a-z]{1,32})(?:@([A-Za-z0-9_]{3,64}))?(?:\s|$)/i.exec(String(text||''));
  if(!m)return null;
  if(m[2]&&botUsername&&m[2].toLowerCase()!==botUsername.toLowerCase())return null;
  return m[1].toLowerCase();
}

export function commandReply(command,snap,cfg){
  const s=snap?.summary||{};
  const community=[cfg.channelUrl?`공지 채널 ${escapeHtml(cfg.channelUrl)}`:null,cfg.groupUrl?`토론 그룹 ${escapeHtml(cfg.groupUrl)}`:null].filter(Boolean).join('\n');
  switch(command){
    case 'start':case 'help':
      return ['<b>IEUM 봇 명령어</b>','/height 현재 블록 높이','/status 노드 상태','/wallet 지갑 받기','/join 함께 만들기(노드·테스터 모집)'].join('\n');
    case 'height':
      return snap?`현재 블록 높이 <b>${fmt(s.height)}</b> (노드 ${fmt(s.onlineNodes)}/${fmt(s.totalNodes)})`:'지금은 노드 상태를 읽지 못했어요. 잠시 후 다시 시도해 주세요.';
    case 'status':{
      if(!snap)return '지금은 노드 상태를 읽지 못했어요. 잠시 후 다시 시도해 주세요.';
      const label={ok:'정상',degraded:'일부 노드 응답 없음',critical:'점검 필요',down:'응답 없음'}[healthState(snap)];
      return [`<b>체인 상태: ${label}</b>`,`높이 ${fmt(s.height)} · 노드 ${fmt(s.onlineNodes)}/${fmt(s.totalNodes)}`,snap.chainVersion?`체인 버전 ${escapeHtml(snap.chainVersion)}`:null,`${SITE}/nodes`].filter(Boolean).join('\n');
    }
    case 'wallet':
      return ['<b>IEUM 지갑</b>',`웹 지갑 ${SITE}/wallet`,'앱 내려받기 https://github.com/c4ei/ieum-wallet/releases'].join('\n');
    case 'join':
      return ['<b>IEUM 함께 만들기</b>','저장 제공 노드 운영, 테스트넷 제보, 사용 후기로 참여할 수 있어요.',`${SITE}/join`,community||null].filter(Boolean).join('\n');
    default:return null;
  }
}

// 텔레그램 입력창에 "/"를 치면 뜨는 명령어 목록. commandReply와 같이 맞춘다.
export const BOT_COMMANDS=[
  {command:'height',description:'현재 블록 높이'},
  {command:'status',description:'노드·체인 상태'},
  {command:'wallet',description:'지갑 받기'},
  {command:'join',description:'함께 만들기 (노드·테스터 모집)'},
  {command:'help',description:'명령어 도움말'}
];

export function createTelegramBot({cfg,snapshot,query,fetchImpl=globalThis.fetch,log=console,intervals={}}){
  const redact=v=>String(v instanceof Error?v.message:v).split(cfg.token).join('***');
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const timers=[];let starting=false,stopped=false,running=false,username=null,offset=0,alertState=null;const lastReply=new Map();

  async function api(method,params={},timeoutMs=cfg.timeoutMs){
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),timeoutMs);
    try{
      const res=await fetchImpl(`${cfg.apiBase}/bot${cfg.token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:ctrl.signal});
      const body=await res.json().catch(()=>({}));
      if(!body.ok){const e=new Error(`Telegram ${method} 실패: ${body.description||`HTTP ${res.status}`}`);e.retryAfter=body.parameters?.retry_after;throw e;}
      return body.result;
    }catch(error){throw new Error(redact(error));}
    finally{clearTimeout(timer);}
  }
  async function send(chatId,text){
    for(let attempt=0;;attempt++){
      try{return await api('sendMessage',{chat_id:chatId,text,parse_mode:'HTML',disable_web_page_preview:true});}
      catch(error){
        if(attempt>=cfg.retries){log.error(`[telegram] ${chatId} 전송 실패: ${redact(error)}`);return null;}
        await sleep(Math.min(Number(error.retryAfter)||2,30)*1000);
      }
    }
  }
  const getState=async key=>(await query('SELECT value FROM explorer_state WHERE key=$1',[key])).rows[0]?.value??null;
  const setState=(key,value)=>query('INSERT INTO explorer_state(key,value,updated_at) VALUES($1,$2,now()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()',[key,value]);
  const safeSnapshot=()=>snapshot().catch(()=>null);

  async function checkReleases(){
    if(!cfg.channel)return;
    for(const repo of cfg.repos){
      try{
        const res=await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=10`,{headers:{accept:'application/vnd.github+json','user-agent':'ieum-manager'}});
        if(!res.ok)throw new Error(`GitHub HTTP ${res.status}`);
        const key=`telegram:releases:${repo}`,raw=await getState(key);
        const {post,seen}=pickNewReleases(raw?JSON.parse(raw):null,await res.json());
        // 못 보낸 릴리스는 "본 것"에서 빼서 다음 확인(30분 뒤) 때 다시 올린다.
        const failed=new Set();
        for(const release of post)if(failed.size||!await send(cfg.channel,releaseText(repo,release)))failed.add(release.tag_name);else log.log(`[telegram] 릴리스 공지 ${repo} ${release.tag_name}`);
        await setState(key,JSON.stringify(seen.filter(tag=>!failed.has(tag))));
      }catch(error){log.error(`[telegram] ${repo} 릴리스 확인 실패: ${redact(error)}`);}
    }
  }
  async function dailyActivity(){
    const since=Math.floor(Date.now()/1000)-86400;
    const row=(await query('SELECT count(*)::int AS blocks,coalesce(sum(tx_count),0)::int AS txs FROM blocks WHERE (CASE WHEN timestamp>100000000000 THEN timestamp/1000 ELSE timestamp END)>=$1',[since])).rows[0];
    return row||null;
  }
  async function checkDaily(){
    if(!cfg.channel)return;
    const {date,hour}=kstClock();
    if(hour<cfg.dailyHourKst||await getState('telegram:daily')===date)return;
    // 보내기에 성공한 날만 기록한다. 실패하면(봇 권한 없음 등) 다음 확인 때 다시 시도한다.
    const activity=await dailyActivity().catch(()=>null);
    if(await send(cfg.channel,dailyText(date,await safeSnapshot(),activity))){await setState('telegram:daily',date);log.log(`[telegram] 일일 리포트 전송 ${date}`);}
  }
  async function checkHealth(){
    if(!cfg.admins.length)return;
    const {state,text}=nextAlert(alertState,await safeSnapshot());alertState=state;
    if(text){log.log(`[telegram] 상태 알림: ${state.status}`);for(const id of cfg.admins)await send(id,text);}
  }
  async function handleUpdate(update){
    const msg=update?.message;if(!msg?.text||!msg.chat)return;
    const command=parseCommand(msg.text,username);if(!command)return;
    const chatId=msg.chat.id,now=Date.now();
    log.log(`[telegram] /${command} 수신 (${msg.chat.type})`);
    if(now-(lastReply.get(chatId)||0)<3000)return;
    const reply=commandReply(command,['height','status'].includes(command)?await safeSnapshot():null,cfg);
    if(!reply)return;
    lastReply.set(chatId,now);if(lastReply.size>5000)lastReply.clear();
    await api('sendMessage',{chat_id:chatId,text:reply,parse_mode:'HTML',disable_web_page_preview:true,reply_to_message_id:msg.message_id}).catch(error=>log.error(`[telegram] 응답 실패: ${redact(error)}`));
  }
  async function pollLoop(){
    while(running){
      try{
        const updates=await api('getUpdates',{offset,timeout:25,allowed_updates:['message']},cfg.timeoutMs+30000);
        for(const update of updates){offset=update.update_id+1;await handleUpdate(update);}
      }catch(error){if(running){log.error(`[telegram] 수신 실패: ${redact(error)}`);await sleep(5000);}}
    }
  }
  const every=(fn,ms,first)=>{const run=()=>fn().catch(error=>log.error(`[telegram] ${redact(error)}`));timers.push(setTimeout(run,first),setInterval(run,ms));};

  return {
    handleUpdate,checkReleases,checkDaily,checkHealth,
    async start(){
      if(!cfg.enabled||running||starting)return false;
      if(cfg.forceIpv4)dns.setDefaultResultOrder('ipv4first');
      // 컨테이너가 막 켜졌을 때는 네트워크가 잠깐 안 될 수 있어 다시 시도한다. 토큰이 틀린 경우(401)만 바로 포기한다.
      starting=true;stopped=false;
      for(let attempt=0;;attempt++){
        try{username=(await api('getMe')).username;await api('deleteWebhook',{drop_pending_updates:false});break;}
        catch(error){
          const fatal=/Unauthorized|Not Found|HTTP 40[14]/.test(error.message);
          log.error(`[telegram] 봇 시작 실패: ${redact(error)}${fatal?' (토큰 확인 필요)':' · 잠시 후 다시 시도'}`);
          if(fatal||stopped){starting=false;return false;}
          await sleep(Math.min((intervals.startRetry??5000)*2**attempt,60_000));
          if(stopped){starting=false;return false;}
        }
      }
      starting=false;
      // 실패해도 명령 응답은 되므로 봇은 계속 켠다.
      await api('setMyCommands',{commands:BOT_COMMANDS}).catch(error=>log.error(`[telegram] 명령어 목록 등록 실패: ${redact(error)}`));
      running=true;
      log.log(`[telegram] @${username} 시작 · 채널 ${cfg.channel||'없음'} · 관리자 ${cfg.admins.length}명`);
      pollLoop();
      every(checkReleases,intervals.releases??30*60_000,intervals.firstRelease??15_000);
      every(checkDaily,intervals.daily??5*60_000,intervals.firstDaily??30_000);
      every(checkHealth,intervals.health??60_000,intervals.firstHealth??45_000);
      return true;
    },
    stop(){stopped=true;running=false;for(const t of timers){clearTimeout(t);clearInterval(t);}timers.length=0;}
  };
}
