// 공증 API(1.0.0.58): 고객은 API 키로 파일 해시만 보내고, 서비스 공증 지갑(IEUM_PROOF_PQ_SEED)이 대신 서명합니다.
// 여러 해시는 머클 루트 하나로 묶어 거래 1건에 기록하고, 파일마다 루트까지의 경로를 증명서에 담습니다.
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {concat,getAddress,id as keccakText,keccak256,toUtf8Bytes} from 'ethers';
import {attestInterface,FILE_SCHEMA,HASH_PATTERN} from './attest.js';

export const BATCH_SCHEMA=keccakText('ieum.file.batch.v1');
export const PROOF_LOCK=210040058;
export const MAX_BATCH=1000;
export const KEY_PREFIX='ipk_';
export const MAX_KEYS=3;

// 요금제. 사용량은 공증한 파일(해시) 수로 셉니다. 가격은 USDT(Polygon·Tron) 기준이고 결제는 1.0.0.59에서 붙입니다.
export const PLANS=[
  {id:'free',name:'무료',monthlyQuota:100,priceUsdt:0},
  {id:'starter',name:'스타터',monthlyQuota:2000,priceUsdt:19},
  {id:'business',name:'비즈니스',monthlyQuota:20000,priceUsdt:99},
  {id:'enterprise',name:'엔터프라이즈',monthlyQuota:null,priceUsdt:null},
];
export const planOf=id=>PLANS.find(p=>p.id===id)||PLANS[0];

// 한국 시간 기준 달(YYYY-MM).
export const monthKey=(date=new Date())=>new Date(date.getTime()+9*3600_000).toISOString().slice(0,7);

export function normalizeHashes(input){
  const list=Array.isArray(input)?input:[];
  if(!list.length)throw new Error('hashes 배열에 파일 해시를 1개 이상 넣어 주세요.');
  if(list.length>MAX_BATCH)throw new Error(`한 번에 최대 ${MAX_BATCH}개까지 공증할 수 있습니다.`);
  const out=[],seen=new Set();
  for(const raw of list){
    const hash=String(raw?.hash??raw??'').trim().toLowerCase(),label=String(raw?.label??'').trim().slice(0,120);
    if(!HASH_PATTERN.test(hash))throw new Error(`파일 해시가 올바르지 않습니다: ${hash.slice(0,20)}`);
    if(/^0x0{64}$/.test(hash))throw new Error('빈 해시(0x000…)는 공증할 수 없습니다.');
    if(seen.has(hash))continue;seen.add(hash);out.push({hash,label});
  }
  return out;
}

// 두 값을 정렬해 붙인 뒤 keccak256. 정렬하므로 경로에는 형제 값만 있으면 됩니다(좌우 표시 불필요).
const pair=(a,b)=>keccak256(concat(a<b?[a,b]:[b,a]));
export function merkle(hashes){
  if(!hashes.length)throw new Error('빈 목록');
  let level=hashes.map(h=>h.toLowerCase());const paths=hashes.map(()=>[]);let index=hashes.map((_,i)=>i);
  while(level.length>1){
    const next=[];
    for(let i=0;i<level.length;i+=2)next.push(i+1<level.length?pair(level[i],level[i+1]):level[i]);
    index=index.map((pos,leaf)=>{const sib=pos^1;if(sib<level.length)paths[leaf].push(level[sib]);return pos>>1;});
    level=next;
  }
  return {root:level[0],paths};
}
export function verifyPath(leaf,path,root){let node=String(leaf).toLowerCase();for(const sib of path||[])node=pair(node,String(sib).toLowerCase());return node===String(root).toLowerCase();}

// 고객 계정마다 고정된 가짜 주소. 계약의 subject 칸에 넣어 계정별 기록을 계약에서도 찾을 수 있게 합니다(개인정보 아님).
export const subjectOf=accountId=>getAddress(`0x${keccak256(toUtf8Bytes(`ieum-proof-account:${accountId}`)).slice(-40)}`);

export const hashKey=key=>createHash('sha256').update(String(key)).digest('hex');
export function newApiKey(){const key=`${KEY_PREFIX}${randomBytes(24).toString('base64url')}`;return {key,hash:hashKey(key),prefix:key.slice(0,10)};}
export function readApiKey(req){
  const header=String(req.headers['x-api-key']||'').trim()||String(req.headers.authorization||'').replace(/^Bearer\s+/i,'').trim();
  return header.startsWith(KEY_PREFIX)&&header.length<=80?header:'';
}

export function attestData(schema,subject,root){return attestInterface.encodeFunctionData('attest',[schema,subject,root,0]);}
export const schemaFor=count=>count===1?FILE_SCHEMA:BATCH_SCHEMA;

// ---------- DB ----------
export async function accountByOwner(query,owner){return (await query('SELECT * FROM ieum_proof_accounts WHERE owner=$1',[owner])).rows[0]||null;}
export async function ensureAccount(query,owner,displayName=''){
  const found=await accountByOwner(query,owner);if(found)return found;
  const id=randomUUID();
  await query("INSERT INTO ieum_proof_accounts(id,owner,display_name) VALUES($1,$2,$3) ON CONFLICT(owner) DO NOTHING",[id,owner,String(displayName).slice(0,60)]);
  return accountByOwner(query,owner);
}
export async function accountByKey(query,key){
  if(!key)return null;
  const row=(await query(`SELECT a.*,k.id AS key_id FROM ieum_proof_keys k JOIN ieum_proof_accounts a ON a.id=k.account_id
    WHERE k.key_hash=$1 AND k.revoked_at IS NULL`,[hashKey(key)])).rows[0];
  if(!row)return null;
  query('UPDATE ieum_proof_keys SET last_used_at=now() WHERE id=$1',[row.key_id]).catch(()=>{});
  return row;
}
export const effectiveQuota=account=>{
  const expired=account.plan!=='free'&&account.plan_until&&new Date(account.plan_until)<new Date();
  return expired?planOf('free').monthlyQuota:Number(account.monthly_quota);
};
export async function usageOf(query,account){
  const month=monthKey(),used=Number((await query('SELECT used FROM ieum_proof_usage WHERE account_id=$1 AND month=$2',[account.id,month])).rows[0]?.used||0);
  const quota=effectiveQuota(account);
  return {month,used,quota,remaining:Math.max(0,quota-used),plan:account.plan,planUntil:account.plan_until};
}

// 한도 안에서만 묶음을 만들고 사용량을 늘립니다(같은 트랜잭션). 실패하면 사용량을 되돌립니다.
export async function reserveBatch(client,account,items){
  const month=monthKey(),quota=effectiveQuota(account);
  await client.query('BEGIN');
  try{
    await client.query('INSERT INTO ieum_proof_usage(account_id,month,used) VALUES($1,$2,0) ON CONFLICT DO NOTHING',[account.id,month]);
    const used=Number((await client.query('SELECT used FROM ieum_proof_usage WHERE account_id=$1 AND month=$2 FOR UPDATE',[account.id,month])).rows[0].used);
    if(used+items.length>quota)throw Object.assign(new Error(`이번 달 공증 한도를 넘습니다. (남은 ${Math.max(0,quota-used)}건, 요청 ${items.length}건)`),{status:429});
    const {root,paths}=merkle(items.map(i=>i.hash)),id=randomUUID(),schema=schemaFor(items.length);
    await client.query('INSERT INTO ieum_proof_batches(id,account_id,root,schema,item_count) VALUES($1,$2,$3,$4,$5)',[id,account.id,root,schema,items.length]);
    for(let i=0;i<items.length;i++)await client.query('INSERT INTO ieum_proof_items(batch_id,idx,hash,label,path) VALUES($1,$2,$3,$4,$5)',[id,i,items[i].hash,items[i].label,JSON.stringify(paths[i])]);
    await client.query('UPDATE ieum_proof_usage SET used=used+$3 WHERE account_id=$1 AND month=$2',[account.id,month,items.length]);
    await client.query('COMMIT');
    return {id,root,schema,paths};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
}
export async function refundBatch(query,batch){
  await query("UPDATE ieum_proof_usage SET used=GREATEST(0,used-$3) WHERE account_id=$1 AND month=$2",[batch.account_id,monthKey(new Date(batch.created_at)),batch.item_count]);
}

export async function batchView(query,id,accountId){
  const batch=(await query('SELECT * FROM ieum_proof_batches WHERE id=$1 AND ($2::uuid IS NULL OR account_id=$2)',[id,accountId||null])).rows[0];
  if(!batch)return null;
  const items=(await query('SELECT idx,hash,label,path FROM ieum_proof_items WHERE batch_id=$1 ORDER BY idx',[id])).rows;
  return {id:batch.id,status:batch.status,root:batch.root,schema:batch.schema===FILE_SCHEMA?'file':'batch',count:batch.item_count,
    txHash:batch.tx_hash,uid:batch.uid,blockNumber:batch.block_number==null?null:Number(batch.block_number),error:batch.status==='failed'?batch.last_error:null,
    createdAt:batch.created_at,items:items.map(i=>({hash:i.hash,label:i.label,path:i.path,certificate:`/proof/cert?hash=${i.hash}&batch=${batch.id}`}))};
}

// 공개 확인: 이 파일 해시가 들어간 묶음 공증 기록(확정된 것만). 계정 이름은 계정이 정한 표시 이름만 보여 줍니다.
export async function recordsByHash(query,hash){
  return (await query(`SELECT i.hash,i.path,i.label,b.id AS batch,b.root,b.schema,b.tx_hash,b.uid,b.block_number,b.item_count,b.updated_at,a.display_name
    FROM ieum_proof_items i JOIN ieum_proof_batches b ON b.id=i.batch_id JOIN ieum_proof_accounts a ON a.id=b.account_id
    WHERE i.hash=$1 AND b.status='confirmed' ORDER BY b.block_number ASC NULLS LAST LIMIT 20`,[hash.toLowerCase()])).rows
    .map(r=>({batch:r.batch,root:r.root,path:r.path,schema:r.schema===FILE_SCHEMA?'file':'batch',txHash:r.tx_hash,uid:r.uid,
      blockNumber:r.block_number==null?null:Number(r.block_number),count:r.item_count,account:r.display_name||null,pathValid:verifyPath(r.hash,r.path,r.root)}));
}

// ---------- 체인 기록 ----------
// 공증 지갑 하나가 순서대로 보내도록 DB 잠금 안에서 nonce를 정합니다. 영수증은 따로 확인합니다(confirmBatch).
export async function submitBatch({pool,call,wallet,contract,batchId,pqEvmGas,signPqEvm,pqEvmAlias}){
  const client=await pool.connect();
  try{
    await client.query('SELECT pg_advisory_lock($1)',[PROOF_LOCK]);
    const batch=(await client.query('SELECT * FROM ieum_proof_batches WHERE id=$1',[batchId])).rows[0];
    if(!batch||batch.status!=='pending')return batch?.tx_hash||null;
    try{
      const data=attestData(batch.schema,subjectOf(batch.account_id),batch.root),alias=pqEvmAlias(wallet.address);
      const gas=await pqEvmGas(call,{from:wallet.address,alias,to:contract,data,value:0n});
      const nonce=Number(BigInt(await call('eth_getTransactionCount',[wallet.address,'pending'])));
      const signed=signPqEvm(wallet,{to:contract,value:0n,nonce,data,...gas});
      const hash=(await call('ieum_sendSignedTransaction',[JSON.parse(signed.raw)]))||signed.expectedHash;
      await client.query("UPDATE ieum_proof_batches SET status='sent',tx_hash=$2,updated_at=now() WHERE id=$1",[batchId,hash]);
      return hash;
    }catch(error){
      await client.query("UPDATE ieum_proof_batches SET status='failed',last_error=$2,updated_at=now() WHERE id=$1",[batchId,String(error.message).slice(0,300)]);
      await refundBatch((sql,params)=>client.query(sql,params),batch).catch(()=>{});
      throw error;
    }
  }finally{await client.query('SELECT pg_advisory_unlock($1)',[PROOF_LOCK]).catch(()=>{});client.release();}
}

const ATTESTED=attestInterface.getEvent('Attested').topicHash;
export async function confirmBatch({query,call,contract,batch}){
  if(batch.status!=='sent'||!batch.tx_hash)return batch.status;
  const receipt=await call('eth_getTransactionReceipt',[batch.tx_hash]);
  if(!receipt)return 'sent';
  if(Number(receipt.status)!==1){
    await query("UPDATE ieum_proof_batches SET status='failed',last_error='체인이 거래를 되돌렸습니다.',updated_at=now() WHERE id=$1",[batch.id]);
    await refundBatch(query,batch);return 'failed';
  }
  const log=(receipt.logs||[]).find(l=>l.topics?.[0]===ATTESTED&&String(l.address).toLowerCase()===contract.toLowerCase());
  await query("UPDATE ieum_proof_batches SET status='confirmed',uid=$2,block_number=$3,updated_at=now() WHERE id=$1",[batch.id,log?.topics?.[1]||null,Number(BigInt(receipt.blockNumber))]);
  return 'confirmed';
}
