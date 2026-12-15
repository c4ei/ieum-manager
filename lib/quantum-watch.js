// 양자 위험 주소 감시(1.0.0.65). 등록한 주소를 몇 시간마다 다시 확인해 위험도·공개키 노출·잔액이 바뀌면 이메일·웹훅으로 알립니다.
// 요금: 주소 1개를 한 달 감시하면 공증 요금제 한도 1건. 등록할 때 이번 달 1건, 새 달이 되면 다시 1건씩 씁니다.
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import {classify} from './quantum-check.js';
import {effectiveQuota,monthKey} from './proof-service.js';

export const WATCH_MAX=1000,EVENT_KEEP_DAYS=90,DELIVERY_ATTEMPTS=5;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export const validOwnerEmail=v=>/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,63}$/.test(String(v||''));

// 웹훅 주소: https만, 내부망·사설 주소로는 보내지 않습니다(SSRF 방지).
export function privateIp(ip){
  if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);
    return a===0||a===10||a===127||a>=224||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127)||(a===198&&(b===18||b===19));}
  const v=ip.toLowerCase();
  if(v.startsWith('::ffff:'))return privateIp(v.slice(7))||!isIP(v.slice(7));
  return v==='::'||v==='::1'||/^f[cd]/.test(v)||/^fe[89ab]/.test(v)||v.startsWith('ff');
}
export async function checkWebhookUrl(raw,{resolve=lookup}={}){
  if(!raw)return '';
  let u;try{u=new URL(String(raw).trim());}catch{throw fail('웹훅 주소가 올바르지 않습니다.');}
  if(u.protocol!=='https:')throw fail('웹훅 주소는 https://로 시작해야 합니다.');
  if(u.username||u.password)throw fail('웹훅 주소에 아이디·비밀번호를 넣을 수 없습니다.');
  if(u.href.length>500)throw fail('웹훅 주소가 너무 깁니다.');
  const host=u.hostname.replace(/^\[|\]$/g,'').toLowerCase();
  if(host==='localhost'||/\.(localhost|local|internal|lan|home|corp)$/.test(host))throw fail('내부망 주소로는 웹훅을 보낼 수 없습니다.');
  const ips=isIP(host)?[host]:(await resolve(host,{all:true}).catch(()=>{throw fail('웹훅 주소의 도메인을 찾을 수 없습니다.');})).map(x=>x.address);
  if(!ips.length||ips.some(privateIp))throw fail('내부망 주소로는 웹훅을 보낼 수 없습니다.');
  return u.href;
}

// 한 달 사용료(1건)를 이번 달에 아직 안 냈으면 냅니다. 한도가 모자라면 false.
async function chargeMonth(client,watchId,account,month=monthKey()){
  await client.query('INSERT INTO ieum_proof_usage(account_id,month,used) VALUES($1,$2,0) ON CONFLICT DO NOTHING',[account.id,month]);
  const used=Number((await client.query('SELECT used FROM ieum_proof_usage WHERE account_id=$1 AND month=$2 FOR UPDATE',[account.id,month])).rows[0].used);
  if(used+1>effectiveQuota(account))return false;
  await client.query('UPDATE ieum_proof_usage SET used=used+1 WHERE account_id=$1 AND month=$2',[account.id,month]);
  if(watchId)await client.query('UPDATE ieum_quantum_watches SET billed_month=$2 WHERE id=$1',[watchId,month]);
  return true;
}
async function tx(pool,fn){const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}

export async function createWatch(pool,account,input,{resolve}={}){
  const c=classify(String(input?.address||'').trim());
  if(!c)throw fail('비트코인·이더리움 주소가 올바르지 않습니다.');
  const webhook=await checkWebhookUrl(input.webhook,{resolve}),email=input.email!==false&&validOwnerEmail(account.owner);
  if(!webhook&&!email)throw fail('알림 받을 곳이 없습니다. 웹훅 주소를 넣거나 이메일 알림을 켜 주세요.');
  const secret=webhook?`whsec_${randomBytes(24).toString('base64url')}`:null,id=randomUUID();
  return tx(pool,async client=>{
    const n=Number((await client.query('SELECT count(*)::int n FROM ieum_quantum_watches WHERE account_id=$1',[account.id])).rows[0].n);
    if(n>=WATCH_MAX)throw fail(`감시 주소는 계정당 최대 ${WATCH_MAX}개입니다.`);
    if((await client.query('SELECT 1 FROM ieum_quantum_watches WHERE account_id=$1 AND lower(address)=lower($2)',[account.id,c.address])).rows.length)throw fail('이미 감시 중인 주소입니다.',409);
    await client.query(`INSERT INTO ieum_quantum_watches(id,account_id,address,chain,label,notify_email,webhook_url,webhook_secret) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [id,account.id,c.address,c.chain,String(input.label||'').slice(0,80),email,webhook||null,secret]);
    if(!await chargeMonth(client,id,account))throw fail('이번 달 사용 한도가 남아 있지 않습니다.',429);
    return {id,address:c.address,chain:c.chain,webhookSecret:secret};
  });
}

export async function updateWatch(pool,account,id,input,{resolve}={}){
  const row=(await pool.query('SELECT * FROM ieum_quantum_watches WHERE id=$1 AND account_id=$2',[id,account.id])).rows[0];
  if(!row)return null;
  const set={label:row.label,notify_email:row.notify_email,webhook_url:row.webhook_url,webhook_secret:row.webhook_secret};
  if(input.label!==undefined)set.label=String(input.label||'').slice(0,80);
  if(input.email!==undefined)set.notify_email=!!input.email&&validOwnerEmail(account.owner);
  if(input.webhook!==undefined){set.webhook_url=await checkWebhookUrl(input.webhook,{resolve})||null;if(!set.webhook_url)set.webhook_secret=null;}
  let secret=null;
  if(set.webhook_url&&(!set.webhook_secret||input.rotateSecret))secret=set.webhook_secret=`whsec_${randomBytes(24).toString('base64url')}`;
  if(!set.webhook_url&&!set.notify_email)throw fail('알림 받을 곳이 없습니다. 웹훅 주소를 넣거나 이메일 알림을 켜 주세요.');
  await tx(pool,async client=>{
    await client.query('UPDATE ieum_quantum_watches SET label=$3,notify_email=$4,webhook_url=$5,webhook_secret=$6 WHERE id=$1 AND account_id=$2',[id,account.id,set.label,set.notify_email,set.webhook_url,set.webhook_secret]);
    if(input.active===false)await client.query("UPDATE ieum_quantum_watches SET status='paused' WHERE id=$1",[id]);
    if(input.active===true&&row.status!=='active'){
      if(row.billed_month!==monthKey()&&!await chargeMonth(client,id,account))throw fail('이번 달 사용 한도가 남아 있지 않습니다.',429);
      await client.query("UPDATE ieum_quantum_watches SET status='active',next_check_at=now() WHERE id=$1",[id]);
    }
  });
  return {ok:true,webhookSecret:secret};
}

export const deleteWatch=(query,account,id)=>query('DELETE FROM ieum_quantum_watches WHERE id=$1 AND account_id=$2',[id,account.id]).then(r=>r.rowCount>0);

const view=w=>({id:w.id,address:w.address,chain:w.chain,label:w.label,status:w.status,email:w.notify_email,webhook:w.webhook_url||null,
  webhookSecretHint:w.webhook_secret?`${w.webhook_secret.slice(0,10)}…`:null,risk:w.last_result?.risk||null,balance:w.last_result?.balance??null,unit:w.last_result?.unit||null,
  exposed:w.last_result?.exposed??null,lastCheckedAt:w.last_checked_at,nextCheckAt:w.next_check_at,createdAt:w.created_at,lastError:w.last_error||null});
export async function watchesOf(query,accountId){
  return (await query('SELECT * FROM ieum_quantum_watches WHERE account_id=$1 ORDER BY created_at DESC',[accountId])).rows.map(view);
}
export async function watchView(query,id,accountId){
  const w=(await query('SELECT * FROM ieum_quantum_watches WHERE id=$1 AND account_id=$2',[id,accountId])).rows[0];
  if(!w)return null;
  const events=(await query('SELECT id,kind,before,after,created_at,email_state,webhook_state FROM ieum_quantum_watch_events WHERE watch_id=$1 ORDER BY id DESC LIMIT 30',[id])).rows
    .map(e=>({id:Number(e.id),kind:e.kind,before:e.before,after:e.after,createdAt:e.created_at,email:e.email_state,webhook:e.webhook_state}));
  return {...view(w),events};
}

// 이전 결과와 새 결과를 비교해 알릴 변화를 돌려줍니다. 첫 확인(prev 없음)은 기준점이라 알리지 않습니다.
export function diffResult(prev,next){
  if(!prev)return [];
  const out=[];
  if(prev.risk!==next.risk)out.push({kind:'risk',before:prev.risk,after:next.risk});
  if(!prev.exposed&&next.exposed)out.push({kind:'exposed',before:false,after:true});
  if(String(prev.balance??'')!==String(next.balance??''))out.push({kind:'balance',before:prev.balance??null,after:next.balance??null});
  return out;
}
const keep=r=>({chain:r.chain,type:r.type,risk:r.risk,exposed:r.exposed,balance:r.balance,unit:r.unit,reasons:r.reasons});

// 확인할 때가 된 감시 주소를 perTick개씩 다시 확인합니다. 새 달이면 먼저 한 달 사용료를 내고, 한도가 모자라면 멈춥니다.
export async function processWatches({pool,check,perTick=2,hours=6,now=new Date()}){
  const rows=(await pool.query(`SELECT w.*,a.owner,a.plan,a.monthly_quota,a.plan_until,a.disabled FROM ieum_quantum_watches w JOIN ieum_proof_accounts a ON a.id=w.account_id
    WHERE w.status='active' AND w.next_check_at<=$2 ORDER BY w.next_check_at LIMIT $1`,[perTick,now])).rows;
  for(const w of rows){
    const account={id:w.account_id,owner:w.owner,plan:w.plan,monthly_quota:w.monthly_quota,plan_until:w.plan_until};
    if(w.disabled){await pool.query("UPDATE ieum_quantum_watches SET status='paused',last_error=$2 WHERE id=$1",[w.id,'계정이 멈춰 있습니다.']);continue;}
    if(w.billed_month!==monthKey(now)){
      const ok=await tx(pool,c=>chargeMonth(c,w.id,account,monthKey(now)));
      if(!ok){await pool.query("UPDATE ieum_quantum_watches SET status='quota',last_error=$2 WHERE id=$1",[w.id,'이번 달 사용 한도가 모자라 감시를 멈췄습니다.']);
        await addEvents(pool.query.bind(pool),w,[{kind:'paused',before:null,after:'quota'}]);continue;}
    }
    try{
      const r=keep(await check(w.address));
      const events=diffResult(w.last_result,r);
      await pool.query('UPDATE ieum_quantum_watches SET last_result=$2,last_checked_at=$3,next_check_at=$3::timestamptz+make_interval(hours=>$4),fail_count=0,last_error=NULL WHERE id=$1',[w.id,JSON.stringify(r),now,hours]);
      if(events.length)await addEvents(pool.query.bind(pool),w,events.map(e=>({...e,result:r})));
    }catch(error){
      // 확인 실패는 알리지 않고 15분 뒤(실패가 쌓이면 최대 6시간 뒤) 다시 봅니다.
      const wait=Math.min(hours*60,15*2**Math.min(w.fail_count,5));
      await pool.query('UPDATE ieum_quantum_watches SET fail_count=fail_count+1,last_error=$2,next_check_at=$3::timestamptz+make_interval(mins=>$4) WHERE id=$1',[w.id,String(error.message||'확인 실패').slice(0,200),now,wait]);
    }
  }
  return rows.length;
}
async function addEvents(query,w,events){
  for(const e of events)await query(`INSERT INTO ieum_quantum_watch_events(watch_id,kind,before,after,result,email_state,webhook_state) VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [w.id,e.kind,JSON.stringify(e.before),JSON.stringify(e.after),JSON.stringify(e.result||null),w.notify_email&&validOwnerEmail(w.owner)?'pending':'off',w.webhook_url?'pending':'off']);
}

const RISK_KO={high:'높음',medium:'보통',low:'낮음',none:'없음',unknown:'판단 불가'};
const KIND={risk:['위험도가 바뀌었어요','Risk level changed'],exposed:['공개키가 드러났어요','Public key exposed'],balance:['잔액이 바뀌었어요','Balance changed'],paused:['한도가 모자라 감시를 멈췄어요','Watch paused: monthly limit reached'],test:['테스트 알림','Test alert']};
export function payloadOf(e,w,base='https://iem.aah.name'){
  return {type:`quantum.watch.${e.kind}`,id:String(e.id),createdAt:new Date(e.created_at).toISOString(),
    watch:{id:w.id,address:w.address,chain:w.chain,label:w.label},change:{before:e.before,after:e.after},result:e.result||null,
    checkUrl:`${base}/quantum/check`};
}
export function signBody(secret,body,ts){return 'sha256='+createHmac('sha256',secret).update(`${ts}.${body}`).digest('hex');}
export function mailOf(e,w){
  const [ko,en]=KIND[e.kind]||[e.kind,e.kind],name=w.label?`${w.label} (${w.address})`:w.address;
  const fmt=v=>v==null?'-':RISK_KO[v]?`${RISK_KO[v]} (${v})`:String(v);
  const line=e.kind==='paused'?'':`\n변경 / Change: ${fmt(e.before)} → ${fmt(e.after)}${e.kind==='balance'&&e.result?.unit?' '+e.result.unit:''}`;
  return {subject:`[IEUM 감시] ${ko} · ${w.address.slice(0,10)}…`,
    text:`${ko} / ${en}\n\n주소 / Address: ${name}${line}\n현재 위험도 / Current risk: ${fmt(e.result?.risk)}\n\n다시 확인 / Check again: https://iem.aah.name/quantum/check\n감시 설정 / Manage: https://iem.aah.name/proof/api\n\n이 메일은 IEUM 양자 위험 주소 감시를 등록해서 보내 드렸어요. / You receive this because you set up an IEUM quantum watch.`};
}

// 보내지 못한 알림을 다시 보냅니다. 메일·웹훅은 각각 따로 최대 5번까지.
export async function deliverEvents({query,mailer,post,limit=10,now=new Date()}){
  const rows=(await query(`SELECT e.*,w.address,w.chain,w.label,w.webhook_url,w.webhook_secret,w.notify_email,a.owner FROM ieum_quantum_watch_events e
    JOIN ieum_quantum_watches w ON w.id=e.watch_id JOIN ieum_proof_accounts a ON a.id=w.account_id
    WHERE (e.email_state='pending' OR e.webhook_state='pending') AND e.next_try_at<=$2 ORDER BY e.id LIMIT $1`,[limit,now])).rows;
  for(const e of rows){
    const w={id:e.watch_id,address:e.address,chain:e.chain,label:e.label};
    let email=e.email_state,webhook=e.webhook_state;const errors=[];
    if(email==='pending'){
      if(!mailer||!e.notify_email||!validOwnerEmail(e.owner))email='off';
      else try{const m=mailOf(e,w);await mailer.sendMail({to:e.owner,...m});email='sent';}catch(err){errors.push(`mail: ${err.message}`);if(e.attempts+1>=DELIVERY_ATTEMPTS)email='failed';}
    }
    if(webhook==='pending'){
      if(!e.webhook_url)webhook='off';
      else try{
        const body=JSON.stringify(payloadOf(e,w)),ts=Math.floor(now.getTime()/1000);
        const r=await post(e.webhook_url,{body,headers:{'content-type':'application/json','user-agent':'IEUM-Watch/1','x-ieum-timestamp':String(ts),'x-ieum-signature':signBody(e.webhook_secret,body,ts),'x-ieum-event':`quantum.watch.${e.kind}`}});
        if(r.status<200||r.status>=300)throw new Error(`HTTP ${r.status}`);webhook='sent';
      }catch(err){errors.push(`webhook: ${err.message}`);if(e.attempts+1>=DELIVERY_ATTEMPTS)webhook='failed';}
    }
    await query(`UPDATE ieum_quantum_watch_events SET email_state=$2,webhook_state=$3,attempts=attempts+1,last_error=$4,next_try_at=$5::timestamptz+make_interval(mins=>$6) WHERE id=$1`,
      [e.id,email,webhook,errors.join(' | ').slice(0,300)||null,now,2**Math.min(e.attempts,6)]);
  }
  return rows.length;
}

// 웹훅 보내기: 리다이렉트는 따르지 않고 5초 안에 끝나야 합니다. 보내기 직전에 주소를 다시 검사합니다.
export function webhookPoster({fetchImpl=fetch,resolve}={}){
  return async(url,{body,headers})=>{
    await checkWebhookUrl(url,{resolve});
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),5000);
    try{const r=await fetchImpl(url,{method:'POST',body,headers,redirect:'manual',signal:ctl.signal});return {status:r.status};}finally{clearTimeout(t);}
  };
}

export async function testWatch(query,account,id){
  const w=(await query('SELECT w.*,a.owner FROM ieum_quantum_watches w JOIN ieum_proof_accounts a ON a.id=w.account_id WHERE w.id=$1 AND w.account_id=$2',[id,account.id])).rows[0];
  if(!w)return null;
  const recent=Number((await query("SELECT count(*)::int n FROM ieum_quantum_watch_events WHERE watch_id=$1 AND kind='test' AND created_at>now()-interval '1 hour'",[id])).rows[0].n);
  if(recent>=5)throw fail('테스트 알림은 한 시간에 5번까지 보낼 수 있습니다.',429);
  await addEvents(query,w,[{kind:'test',before:null,after:null,result:w.last_result||null}]);
  return {ok:true};
}

export const purgeWatchEvents=query=>query(`DELETE FROM ieum_quantum_watch_events WHERE created_at<now()-make_interval(days=>${EVENT_KEEP_DAYS})`);
