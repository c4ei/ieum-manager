// Threads 댓글 이벤트(1.0.0.96): 내 게시물 댓글에 적은 IEUM 주소로 소액을 한 번 보냅니다.
// 토큰은 .env(THREADS_ACCESS_TOKEN)에서 처음 읽고, 7일마다 연장한 토큰은 DB(ieum_threads_token)에 둡니다.
import {PQ_ADDRESS} from './pq-payout.js';

const API='https://graph.threads.net/v1.0';
const int=(v,d)=>{const n=Number(v);return Number.isInteger(n)&&n>=0?n:d;};

export function threadsGiveawayConfig(env=process.env){
  return {
    enabled:env.IEUM_THREADS_GIVEAWAY==='1',
    envToken:String(env.THREADS_ACCESS_TOKEN||'').trim(),
    account:String(env.THREADS_ACCOUNT||'').replace(/^@/,'').toLowerCase(),
    amount:String(env.IEUM_THREADS_GIVEAWAY_AMOUNT||'0.001'),
    cap:int(env.IEUM_THREADS_GIVEAWAY_CAP,1000),
    reply:env.IEUM_THREADS_GIVEAWAY_REPLY!=='0',
    replyPerDay:int(env.IEUM_THREADS_GIVEAWAY_REPLY_PER_DAY,200),
    dryRun:env.IEUM_THREADS_GIVEAWAY_DRY_RUN==='1',
    pollMs:Math.max(30_000,int(env.IEUM_THREADS_GIVEAWAY_POLL_MS,60_000)),
  };
}

// 댓글에서 받을 주소를 하나 찾습니다. ieum1을 먼저, 없으면 0x(소문자로 바꿈).
export function extractAddress(text){
  const s=String(text||'');
  const pq=s.toLowerCase().match(/ieum1[02-9ac-hj-np-z]{59}/);
  if(pq&&PQ_ADDRESS.test(pq[0]))return pq[0];
  const evm=s.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/);
  return evm?evm[0].toLowerCase():null;
}

// 새로 지급할 댓글을 고릅니다. 한 계정 1회, 한 주소 1회, 내 계정·내 답글·숨긴 댓글 제외, 상한까지.
// stats에 건너뛴 이유별 건수를 셉니다(같은 댓글을 다음 회차에 또 세지 않도록 이미 처리한 댓글은 세지 않음).
export function planClaims(replies,{taken={usernames:new Set(),addresses:new Set(),replyIds:new Set()},account='',remaining=0}={},stats={}){
  const out=[],users=new Set(taken.usernames),addrs=new Set(taken.addresses);
  const bump=k=>{stats[k]=(stats[k]||0)+1;};
  const sorted=[...replies].sort((a,b)=>String(a.timestamp||'').localeCompare(String(b.timestamp||'')));
  for(const r of sorted){
    const username=String(r.username||'').toLowerCase();
    if(!r.id||taken.replyIds.has(String(r.id)))continue;
    if(r.is_reply_owned_by_me||!username||username===account){bump('mine');continue;}
    bump('seen');
    if(r.hide_status&&r.hide_status!=='NOT_HUSHED'&&r.hide_status!=='UNHUSHED'){bump('hidden');continue;}
    const address=extractAddress(r.text);
    if(!address){bump('noAddress');continue;}
    if(users.has(username)){bump('dupUser');continue;}
    if(addrs.has(address)){bump('dupAddress');continue;}
    if(out.length>=remaining){bump('capReached');continue;}
    users.add(username);addrs.add(address);
    out.push({replyId:String(r.id),username,address});
  }
  stats.planned=(stats.planned||0)+out.length;
  return out;
}

// 답글은 짧게: 금액과 거래 확인 링크만.
export function replyText(amount,txHash){
  return `${amount} IEUM 보냈어요 ✅ https://iem.aah.name/tx/${txHash}`;
}

async function call(fetchImpl,url,init){
  const res=await fetchImpl(url,{...init,signal:AbortSignal.timeout(15_000)});
  const body=await res.json().catch(()=>({}));
  if(!res.ok||body.error)throw new Error(`Threads API ${res.status}: ${String(body.error?.message||'').slice(0,160)}`);
  return body;
}

// 대댓글까지 펼친 전체 댓글(conversation)을 읽습니다.
export async function fetchReplies(token,mediaId,fetchImpl=globalThis.fetch,maxPages=20){
  const items=[];let after='';
  for(let page=0;page<maxPages;page++){
    const q=new URLSearchParams({fields:'id,text,username,timestamp,hide_status,is_reply_owned_by_me',reverse:'false',access_token:token});
    if(after)q.set('after',after);
    const body=await call(fetchImpl,`${API}/${encodeURIComponent(mediaId)}/conversation?${q}`);
    items.push(...(body.data||[]));
    after=body.paging?.cursors?.after||'';
    if(!after||!(body.data||[]).length||!body.paging?.next)break;
  }
  return items;
}

// 게시물 링크(permalink)로 내 게시물 ID를 찾습니다.
export async function findMediaId(token,input,fetchImpl=globalThis.fetch){
  const v=String(input||'').trim();
  if(/^\d{5,30}$/.test(v))return v;
  const code=v.match(/\/post\/([A-Za-z0-9_-]+)/)?.[1];
  if(!code)throw new Error('게시물 ID(숫자) 또는 threads.net 게시물 링크를 넣어 주세요.');
  let after='';
  for(let page=0;page<5;page++){
    const q=new URLSearchParams({fields:'id,permalink,shortcode',limit:'100',access_token:token});
    if(after)q.set('after',after);
    const body=await call(fetchImpl,`${API}/me/threads?${q}`);
    const hit=(body.data||[]).find(p=>p.shortcode===code||String(p.permalink||'').includes(`/post/${code}`));
    if(hit)return String(hit.id);
    after=body.paging?.cursors?.after||'';if(!after)break;
  }
  throw new Error('내 계정 게시물에서 이 링크를 찾지 못했어요.');
}

export async function postReply(token,replyToId,text,fetchImpl=globalThis.fetch){
  const create=await call(fetchImpl,`${API}/me/threads?${new URLSearchParams({media_type:'TEXT',text,reply_to_id:replyToId,access_token:token})}`,{method:'POST'});
  await call(fetchImpl,`${API}/me/threads_publish?${new URLSearchParams({creation_id:create.id,access_token:token})}`,{method:'POST'});
  return create.id;
}

export async function refreshToken(token,fetchImpl=globalThis.fetch){
  const body=await call(fetchImpl,`https://graph.threads.net/refresh_access_token?${new URLSearchParams({grant_type:'th_refresh_token',access_token:token})}`);
  if(!body.access_token)throw new Error('연장 응답에 토큰이 없어요.');
  return {token:body.access_token,expiresIn:Number(body.expires_in)||0};
}

export const REFRESH_EVERY_MS=7*86400_000;
