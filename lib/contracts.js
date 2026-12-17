// 계약·증거 보관(1.0.0.78). 파일은 받지 않고 SHA-256 지문만 다룬다.
// 계약: 만든 사람이 계약서 지문과 서명자(이름·이메일)를 등록 → 서명자는 메일 링크로 들어와 같은 파일을 골라 지문이 맞는지 확인하고 동의
//       → 모두 서명하면 서명 기록(manifest)을 만들어 계약서 지문과 함께 이음체인에 공증한다.
// 요금: 계약 1건 = 공증 한도 20건(만들 때 18건, 완료 공증 때 2건). 무료 요금제는 한 달에 계약 1건.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {monthKey,effectiveQuota} from './proof-service.js';
import {normalizeEmail,validEmail} from './trial-email.js';

export const CONTRACT_UNITS=20,CREATE_UNITS=18,MAX_SIGNERS=5,FREE_CONTRACTS_PER_MONTH=1;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const sha=v=>createHash('sha256').update(String(v)).digest('hex');
export const newToken=()=>randomBytes(32).toString('base64url');
export const tokenHash=t=>sha(`ieum-contract-sign:${t}`);
export const newPublicId=()=>randomBytes(12).toString('base64url');
export const maskEmail=e=>{const [u,d]=String(e).split('@');if(!d)return '';return `${u.slice(0,2)}${'*'.repeat(Math.max(1,u.length-2))}@${d}`;};
const HASH=/^0x[0-9a-f]{64}$/;
const clean=(v,n)=>String(v||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n);

// 서명 기록: 순서·형식을 고정해 같은 내용이면 같은 지문이 나오게 한다.
export function buildManifest(c,signers,completedAt){
  const v2=signers.some(s=>s.sign_image)||Boolean(c.fields?.length);
  return {type:v2?'ieum.contract.v2':'ieum.contract.v1',contract:c.public_id,title:c.title,document:{name:c.doc_name,sha256:c.doc_hash},
    ...(c.fields?.length?{fields:c.fields}:{}),
    signers:signers.slice().sort((a,b)=>a.idx-b.idx).map(s=>({name:s.signed_name||s.name,email:maskEmail(s.email),role:s.is_creator?'creator':'signer',signedAt:new Date(s.signed_at).toISOString(),
      ...(v2?{mark:s.sign_kind||null,signature:imageSha(s.sign_image)}:{})})),
    completedAt:new Date(completedAt).toISOString()};
}
// 서명 위치: 쪽(0부터)과 화면 비율(0~1) 자리, 서명할 사람 순번(0=만든 사람). 최대 60칸.
export const MAX_FIELDS=60;
export function signFields(list,signerCount){
  if(list==null)return [];
  if(!Array.isArray(list)||list.length>MAX_FIELDS)throw fail(`서명 위치는 ${MAX_FIELDS}곳까지 정할 수 있어요.`);
  const r=v=>Math.round(Number(v)*10000)/10000;
  return list.map(f=>{
    const out={signer:Number(f?.signer),page:Number(f?.page),x:r(f?.x),y:r(f?.y),w:r(f?.w),h:r(f?.h)};
    if(!Number.isInteger(out.signer)||out.signer<0||out.signer>signerCount)throw fail('서명 위치의 서명할 사람이 올바르지 않아요.');
    if(!Number.isInteger(out.page)||out.page<0||out.page>1999)throw fail('서명 위치의 쪽 번호가 올바르지 않아요.');
    if(![out.x,out.y,out.w,out.h].every(Number.isFinite)||out.x<0||out.y<0||out.w<0.02||out.h<0.01||out.x+out.w>1.0001||out.y+out.h>1.0001)throw fail('서명 위치가 계약서 밖에 있어요.');
    return out;
  }).sort((a,b)=>a.page-b.page||a.y-b.y||a.x-b.x||a.signer-b.signer);
}
// 서명 그림: 작은 PNG만 받는다(손글씨 draw, 도장 seal). 지문은 서명 기록에 함께 남긴다.
export const MAX_SIGN_IMAGE=90_000;
export function signatureImage(v,kind){
  const s=String(v||'');
  if(!s)throw fail('서명란에 서명하거나 도장을 골라 주세요.');
  if(s.length>MAX_SIGN_IMAGE||!/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(s))throw fail('서명 그림이 올바르지 않아요. 다시 서명해 주세요.');
  const bytes=Buffer.from(s.slice(22),'base64');
  if(bytes.length<60||bytes.readUInt32BE(0)!==0x89504e47)throw fail('서명 그림이 올바르지 않아요. 다시 서명해 주세요.');
  return {image:s,kind:kind==='seal'?'seal':'draw',sha:'0x'+createHash('sha256').update(bytes).digest('hex')};
}
const imageSha=s=>s?'0x'+createHash('sha256').update(Buffer.from(String(s).slice(22),'base64')).digest('hex'):null;
export const manifestHash=m=>'0x'+sha(JSON.stringify(m));

export function contractView(c,signers,{forOwner=false}={}){
  if(!c)return null;
  return {id:c.id,publicId:c.public_id,title:c.title,docName:c.doc_name,docHash:c.doc_hash,status:c.status,createdAt:c.created_at,completedAt:c.completed_at,
    manifestHash:c.manifest_hash||null,batchId:c.batch_id||null,fields:c.fields||[],
    signers:signers.slice().sort((a,b)=>a.idx-b.idx).map(s=>({name:s.signed_name||s.name,email:forOwner?s.email:maskEmail(s.email),creator:s.is_creator,signedAt:s.signed_at,mark:s.signed_at?s.sign_kind||null:null,signature:s.signed_at?s.sign_image||null:null}))};
}

async function signersOf(q,id){return (await q('SELECT * FROM ieum_contract_signers WHERE contract_id=$1 ORDER BY idx',[id])).rows;}

// 계약 만들기: 한도 확인·18건 차감·서명 토큰 발급을 한 트랜잭션으로. 돌려준 tokens는 메일로만 보낸다(만든 사람에게 보여 주지 않음).
export async function createContract(pool,account,input){
  const title=clean(input.title,120),docName=clean(input.docName,160),docHash=String(input.docHash||'').toLowerCase(),creatorName=clean(input.creatorName,60);
  if(!title)throw fail('계약 이름을 적어 주세요.');
  if(!HASH.test(docHash))throw fail('계약서 파일의 지문(SHA-256)이 필요해요.');
  if(!creatorName)throw fail('내 이름(서명에 쓸 이름)을 적어 주세요.');
  const list=Array.isArray(input.signers)?input.signers:[];
  if(!list.length||list.length>MAX_SIGNERS)throw fail(`상대방은 1~${MAX_SIGNERS}명이에요.`);
  const signers=list.map(s=>({name:clean(s.name,60),email:normalizeEmail(s.email)}));
  for(const s of signers){if(!s.name)throw fail('상대방 이름을 적어 주세요.');if(!validEmail(s.email))throw fail(`이메일 주소가 올바르지 않아요: ${s.email||'(빈칸)'}`);}
  if(new Set(signers.map(s=>s.email)).size!==signers.length)throw fail('같은 이메일이 두 번 들어갔어요.');
  const fields=signFields(input.fields,signers.length);
  const month=monthKey(),client=await pool.connect();
  try{
    await client.query('BEGIN');
    const acct=(await client.query('SELECT * FROM ieum_proof_accounts WHERE id=$1 FOR UPDATE',[account.id])).rows[0];
    if(acct.disabled)throw fail('사용이 중지된 계정입니다.',403);
    const free=acct.plan==='free'||Boolean(acct.plan_until&&new Date(acct.plan_until)<new Date());
    if(free){
      const n=Number((await client.query("SELECT count(*)::int n FROM ieum_contracts WHERE account_id=$1 AND month=$2 AND status<>'cancelled'",[acct.id,month])).rows[0].n);
      if(n>=FREE_CONTRACTS_PER_MONTH)throw fail(`무료 요금제는 한 달에 계약 ${FREE_CONTRACTS_PER_MONTH}건까지예요. 스타터 요금제(19 USDT)부터 한 달 100건까지 쓸 수 있어요.`,402);
    }
    await client.query('INSERT INTO ieum_proof_usage(account_id,month,used) VALUES($1,$2,0) ON CONFLICT DO NOTHING',[acct.id,month]);
    const used=Number((await client.query('SELECT used FROM ieum_proof_usage WHERE account_id=$1 AND month=$2 FOR UPDATE',[acct.id,month])).rows[0].used),quota=effectiveQuota(acct);
    if(used+CONTRACT_UNITS>quota)throw fail(`이번 달 공증 한도가 모자라요. 계약 1건에 ${CONTRACT_UNITS}건이 필요해요(남은 ${Math.max(0,quota-used)}건).`,402);
    await client.query('UPDATE ieum_proof_usage SET used=used+$3 WHERE account_id=$1 AND month=$2',[acct.id,month,CREATE_UNITS]);
    const id=randomUUID(),publicId=newPublicId();
    const c=(await client.query(`INSERT INTO ieum_contracts(id,public_id,account_id,title,doc_name,doc_hash,month,units,fields) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id,publicId,acct.id,title,docName,docHash,month,CONTRACT_UNITS,fields.length?JSON.stringify(fields):null])).rows[0];
    await client.query('INSERT INTO ieum_contract_signers(id,contract_id,idx,is_creator,name,email) VALUES($1,$2,0,true,$3,$4)',[randomUUID(),id,creatorName,normalizeEmail(acct.owner)]);
    const tokens=[];
    for(let i=0;i<signers.length;i++){
      const token=newToken();tokens.push({...signers[i],token});
      await client.query('INSERT INTO ieum_contract_signers(id,contract_id,idx,name,email,token_hash,last_sent_at) VALUES($1,$2,$3,$4,$5,$6,now())',[randomUUID(),id,i+1,signers[i].name,signers[i].email,tokenHash(token)]);
    }
    await client.query('COMMIT');
    return {contract:contractView(c,await signersOf((s,v)=>pool.query(s,v),id),{forOwner:true}),tokens};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

export async function listContracts(query,accountId){
  const rows=(await query('SELECT * FROM ieum_contracts WHERE account_id=$1 ORDER BY created_at DESC LIMIT 50',[accountId])).rows;
  return Promise.all(rows.map(async c=>contractView(c,await signersOf(query,c.id),{forOwner:true})));
}

// 서명: 고른 파일 지문이 계약서와 같아야 하고, 동의 표시가 있어야 한다. 모두 서명하면 completed=true.
async function applySign(pool,where,params,{docHash,name,agree,signature,mark,ip,ua}){
  if(agree!==true)throw fail('내용을 확인하고 동의에 표시해 주세요.');
  const sig=signatureImage(signature,mark);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const s=(await client.query(`SELECT s.*,c.status,c.doc_hash FROM ieum_contract_signers s JOIN ieum_contracts c ON c.id=s.contract_id WHERE ${where} FOR UPDATE OF s,c`,params)).rows[0];
    if(!s)throw fail('없는 서명 요청이에요.',404);
    if(s.status!=='open')throw fail(s.status==='completed'?'이미 모두 서명한 계약이에요.':'취소된 계약이에요.',409);
    if(s.signed_at)throw fail('이미 서명했어요.',409);
    if(String(docHash||'').toLowerCase()!==s.doc_hash)throw fail('고른 파일이 계약서와 달라요. 받은 계약서 파일을 그대로 골라 주세요.');
    const signedName=clean(name,60)||s.name;
    await client.query('UPDATE ieum_contract_signers SET signed_at=now(),signed_name=$2,ip_hash=$3,user_agent=$4,sign_image=$5,sign_kind=$6 WHERE id=$1',[s.id,signedName,ip?sha(`ieum-sign-ip:${ip}`).slice(0,32):null,clean(ua,200),sig.image,sig.kind]);
    const left=Number((await client.query('SELECT count(*)::int n FROM ieum_contract_signers WHERE contract_id=$1 AND signed_at IS NULL',[s.contract_id])).rows[0].n);
    let completed=false;
    if(!left){
      const c=(await client.query('SELECT * FROM ieum_contracts WHERE id=$1',[s.contract_id])).rows[0];
      const all=(await client.query('SELECT * FROM ieum_contract_signers WHERE contract_id=$1 ORDER BY idx',[s.contract_id])).rows;
      const at=new Date(),m=buildManifest(c,all,at);
      await client.query("UPDATE ieum_contracts SET status='completed',completed_at=$2,manifest=$3,manifest_hash=$4 WHERE id=$1",[c.id,at,JSON.stringify(m),manifestHash(m)]);
      completed=true;
    }
    await client.query('COMMIT');
    return {contractId:s.contract_id,completed};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}
export const signByToken=(pool,token,input)=>applySign(pool,'s.token_hash=$1',[tokenHash(token)],input);
export const signAsCreator=(pool,accountId,contractId,input)=>applySign(pool,'s.contract_id=$1 AND s.is_creator AND c.account_id=$2',[contractId,accountId],input);

export async function signView(query,token){
  const s=(await query('SELECT * FROM ieum_contract_signers WHERE token_hash=$1',[tokenHash(token)])).rows[0];if(!s)return null;
  const c=(await query('SELECT * FROM ieum_contracts WHERE id=$1',[s.contract_id])).rows[0];
  return {...contractView(c,await signersOf(query,c.id)),me:{idx:s.idx,name:s.name,email:maskEmail(s.email),signedAt:s.signed_at,signature:s.sign_image||null}};
}
export async function publicContract(query,publicId){
  const c=(await query('SELECT * FROM ieum_contracts WHERE public_id=$1',[publicId])).rows[0];if(!c)return null;
  const batch=c.batch_id?(await query('SELECT status,tx_hash FROM ieum_proof_batches WHERE id=$1',[c.batch_id])).rows[0]:null;
  return {...contractView(c,await signersOf(query,c.id)),manifest:c.manifest||null,chain:batch?{status:batch.status,txHash:batch.tx_hash}:null};
}

export async function cancelContract(query,accountId,id){
  const r=await query("UPDATE ieum_contracts SET status='cancelled',cancelled_at=now() WHERE id=$1 AND account_id=$2 AND status='open' RETURNING *",[id,accountId]);
  if(!r.rowCount)throw fail('진행 중인 계약만 취소할 수 있어요.');
  await query('UPDATE ieum_proof_usage SET used=GREATEST(0,used-$3) WHERE account_id=$1 AND month=$2',[accountId,r.rows[0].month,CREATE_UNITS]);
  return true;
}
// 아직 서명하지 않은 상대에게 새 링크를 다시 보낸다(1시간에 한 번). 예전 링크는 더 쓸 수 없다.
export async function reissueTokens(query,accountId,id){
  const c=(await query("SELECT * FROM ieum_contracts WHERE id=$1 AND account_id=$2 AND status='open'",[id,accountId])).rows[0];
  if(!c)throw fail('진행 중인 계약만 다시 보낼 수 있어요.');
  const rows=(await query("SELECT * FROM ieum_contract_signers WHERE contract_id=$1 AND NOT is_creator AND signed_at IS NULL AND (last_sent_at IS NULL OR last_sent_at<now()-interval '1 hour')",[id])).rows;
  const tokens=[];
  for(const s of rows){const token=newToken();await query('UPDATE ieum_contract_signers SET token_hash=$2,last_sent_at=now() WHERE id=$1',[s.id,tokenHash(token)]);tokens.push({name:s.name,email:s.email,token});}
  return {contract:c,tokens};
}

// 메일에 붙일 계약서 파일: 지문이 계약서와 같을 때만 붙이고 서버에는 남기지 않는다.
export const MAX_ATTACH_BYTES=10*1024*1024;
export function mailAttachment(input,docHash){
  if(!input)return null;
  const data=String(input.data||''),name=clean(input.name,120).replace(/[\\/:*?"<>|]/g,'_')||'contract';
  if(!/^[A-Za-z0-9+/]+=*$/.test(data))throw fail('첨부할 계약서 파일을 읽지 못했어요.');
  const content=Buffer.from(data,'base64');
  if(!content.length)throw fail('첨부할 계약서 파일이 비어 있어요.');
  if(content.length>MAX_ATTACH_BYTES)throw fail('메일에는 10MB까지만 첨부할 수 있어요. 첨부 없이 보내고 파일은 따로 전해 주세요.');
  if('0x'+createHash('sha256').update(content).digest('hex')!==String(docHash).toLowerCase())throw fail('첨부할 파일이 계약서 지문과 달라요.');
  return {filename:name,content};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// 메일 본문(HTML): 종이 문서 느낌의 카드 하나와 큰 버튼. 메일 앱이 CSS를 지워도 읽히게 표·인라인 스타일만 쓴다.
export function mailHtml({kicker='IEUM · 전자 계약 서명',title,intro,steps=[],button,link,foot}){
  const serif="'Noto Serif KR','Nanum Myeongjo','AppleMyungjo','Batang',serif";
  return `<!doctype html><html lang="ko"><body style="margin:0;padding:0;background:#ece6da">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ece6da;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbf8f1;border:1px solid #d9cdb3;border-radius:6px">
<tr><td style="padding:34px 34px 8px;text-align:center;font-family:${serif};color:#1d1b17">
<div style="font:600 11px Arial,sans-serif;letter-spacing:4px;color:#a8834a">${esc(kicker)}</div>
<div style="font-size:24px;font-weight:700;margin:14px 0 10px;line-height:1.35">${esc(title)}</div>
<div style="border-top:2px solid #1d1b17;border-bottom:1px solid #1d1b17;height:3px;margin:16px 0 0"></div></td></tr>
<tr><td style="padding:18px 34px 4px;font-family:${serif};color:#3d382f;font-size:15px;line-height:1.8">${intro}
${steps.length?`<ol style="margin:14px 0 0;padding-left:20px">${steps.map(x=>`<li style="margin:6px 0">${x}</li>`).join('')}</ol>`:''}</td></tr>
${button?`<tr><td align="center" style="padding:24px 34px 8px"><a href="${esc(button.url)}" style="display:inline-block;padding:15px 34px;background:#1d1b17;color:#fbf8f1;text-decoration:none;border-radius:4px;border:1px solid #a8834a;font:600 16px ${serif};letter-spacing:2px">${esc(button.label)}</a></td></tr>`:''}
${link?`<tr><td style="padding:10px 34px 0;font:12px Arial,sans-serif;color:#8a8275;text-align:center;word-break:break-all">버튼이 열리지 않으면 이 주소를 눌러 주세요<br><a href="${esc(link)}" style="color:#7a5a24">${esc(link)}</a></td></tr>`:''}
<tr><td style="padding:26px 34px 30px"><div style="border-top:1px solid #e4dccb;padding-top:14px;font:12px/1.7 Arial,sans-serif;color:#8a8275">${foot||''}이음 계약은 블록체인 존재 증명(타임스탬프)이며, 공증인법에 따른 공증을 대신하지 않아요.</div></td></tr>
</table></td></tr></table></body></html>`;
}
export function inviteMail({contract,signer,token,origin,creatorName,attachment=null}){
  const url=`${origin}/sign/${token}`,doc=contract.doc_name||contract.docName||'파일';
  const prep=attachment?`이 메일에 첨부된 계약서 파일(${doc})을 내려받으세요. 열어서 다시 저장하지 말고 받은 그대로 두세요.`:`${creatorName}님에게서 받은 계약서 파일(${doc})을 준비하세요.`;
  return {to:signer.email,subject:`[IEUM] ${contract.title} 서명 요청`,
    ...(attachment?{attachments:[attachment]}:{}),
    text:`${signer.name}님, ${creatorName}님이 "${contract.title}" 계약서 서명을 요청했어요.

1) ${prep}
2) 아래 링크를 열고 그 파일을 고르면, 같은 파일인지 지문(SHA-256)으로 확인해요. 파일은 서버로 보내지 않아요.
3) 내용을 확인하고 서명란에 서명하면 기록되고, 모두 서명하면 이음체인에 기록돼요.

서명 링크(본인만 쓰세요): ${url}

이 링크는 이 메일을 받은 분만 쓸 수 있도록 만든 것이에요. 모르는 요청이면 무시하세요.
이음 계약은 블록체인 존재 증명이며, 공증인법에 따른 공증을 대신하지 않아요.`,
    html:mailHtml({title:contract.title,
      intro:`<b>${esc(signer.name)}</b>님, <b>${esc(creatorName)}</b>님이 아래 계약서에 서명을 요청했습니다.`,
      steps:[esc(prep),'아래 버튼을 눌러 서명 화면을 열고 그 파일을 고르면, 같은 파일인지 지문(SHA-256)으로 확인해요. 파일은 서버로 보내지 않아요.','내용을 확인하고 서명란에 서명하면 기록되고, 모두 서명하면 이음체인에 남아요.'],
      button:{url,label:'계약서 확인하고 서명하기'},link:url,
      foot:'이 링크는 이 메일을 받은 분만 쓸 수 있어요. 모르는 요청이면 무시하세요.<br>'})};
}
export function completedMail({contract,to,origin}){
  const url=`${origin}/contract/${contract.public_id}`;
  return {to,subject:`[IEUM] ${contract.title} 서명 완료`,
    text:`"${contract.title}" 계약에 모두 서명했어요. 증명서: ${url}

증명서에는 계약서 지문(SHA-256)과 서명자·서명 시각이 있고, 이음체인 기록으로 누구나 확인할 수 있어요.
증명서 화면에서 계약서 파일을 고르면 서명이 들어간 완료 PDF를 만들 수 있어요. 계약서 파일은 각자 잘 보관하세요.`,
    html:mailHtml({kicker:'IEUM · 계약 서명 완료',title:contract.title,
      intro:'모든 분이 서명을 마쳤습니다. 증명서에는 계약서 지문(SHA-256), 서명자별 서명란과 서명 시각이 있고, 이음체인 기록으로 누구나 확인할 수 있어요.<br><br>증명서 화면에서 가지고 있는 계약서 파일을 고르면 <b>서명이 들어간 완료 PDF</b>(서명 확인서 포함)를 바로 만들 수 있어요.',
      button:{url,label:'계약 서명 증명서 보기'},link:url,foot:'계약서 파일은 각자 잘 보관하세요. 증명서의 지문과 같은 파일이어야 증거로 쓸 수 있어요.<br>'})};
}

// ---- 증거 보관함 ----
export async function createFolder(query,accountId,name){
  const n=clean(name,80);if(!n)throw fail('보관함 이름을 적어 주세요.');
  const count=Number((await query('SELECT count(*)::int n FROM ieum_vault_folders WHERE account_id=$1',[accountId])).rows[0].n);
  if(count>=100)throw fail('보관함은 100개까지 만들 수 있어요.');
  return (await query('INSERT INTO ieum_vault_folders(id,public_id,account_id,name) VALUES($1,$2,$3,$4) RETURNING id,public_id,name,created_at',[randomUUID(),newPublicId(),accountId,n])).rows[0];
}
export async function listFolders(query,accountId){
  return (await query(`SELECT f.id,f.public_id,f.name,f.created_at,count(i.id)::int items,max(i.created_at) last_at FROM ieum_vault_folders f
    LEFT JOIN ieum_vault_items i ON i.folder_id=f.id WHERE f.account_id=$1 GROUP BY f.id ORDER BY f.created_at DESC`,[accountId])).rows;
}
export function vaultItems(input){
  const list=Array.isArray(input)?input:[];
  if(!list.length||list.length>100)throw fail('한 번에 1~100개 파일을 올릴 수 있어요.');
  return list.map(x=>{const hash=String(x.hash||'').toLowerCase();if(!HASH.test(hash))throw fail('파일 지문(SHA-256)이 올바르지 않아요.');
    const t=x.takenAt?new Date(x.takenAt):null;return {hash,label:clean(x.label,120),note:clean(x.note,300),takenAt:t&&!Number.isNaN(t.getTime())?t:null};});
}
export async function addVaultItems(query,folderId,items,batchId){
  for(const x of items)await query('INSERT INTO ieum_vault_items(id,folder_id,hash,label,note,taken_at,batch_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),folderId,x.hash,x.label,x.note,x.takenAt,batchId]);
}
export async function publicFolder(query,publicId){
  const f=(await query('SELECT * FROM ieum_vault_folders WHERE public_id=$1',[publicId])).rows[0];if(!f)return null;
  const items=(await query(`SELECT i.hash,i.label,i.note,i.taken_at,i.created_at,i.batch_id,b.status,b.tx_hash FROM ieum_vault_items i
    LEFT JOIN ieum_proof_batches b ON b.id=i.batch_id WHERE i.folder_id=$1 ORDER BY i.created_at`,[f.id])).rows;
  return {publicId:f.public_id,name:f.name,createdAt:f.created_at,items:items.map(i=>({hash:i.hash,label:i.label,note:i.note,takenAt:i.taken_at,recordedAt:i.created_at,
    status:i.status||'pending',txHash:i.tx_hash||null,certificate:`/proof/cert?hash=${i.hash}${i.batch_id?`&batch=${i.batch_id}`:''}`}))};
}
