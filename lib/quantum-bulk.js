// 양자 위험 일괄 확인(1.0.0.64). 주소를 작업으로 받아 공개 API 한도에 맞춰 천천히 확인합니다.
// 사용량은 공증 요금제 한도를 함께 씁니다(주소 1개 = 1건). 결과는 7일 뒤 지웁니다.
import {randomUUID} from 'node:crypto';
import {classify} from './quantum-check.js';
import {effectiveQuota,monthKey} from './proof-service.js';
import {formatUsdt,reportPriceUnits} from './proof-pay.js';

export const BULK_MAX=5000,KEEP_DAYS=7,MAX_ATTEMPTS=3;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});

// 줄·쉼표·공백으로 나뉜 글이나 배열을 받아 올바른 주소만 순서대로, 겹치지 않게 돌려줍니다.
export function normalizeAddresses(input){
  const raw=(Array.isArray(input)?input:String(input||'').split(/[\s,;]+/)).map(x=>String(x||'').trim()).filter(Boolean);
  const seen=new Set(),valid=[],invalid=[];
  for(const a of raw){const c=classify(a);if(!c){if(invalid.length<50)invalid.push(a.slice(0,100));continue;}
    const key=c.address.toLowerCase();if(seen.has(key))continue;seen.add(key);valid.push(c.address);}
  if(!valid.length)throw fail('확인할 비트코인·이더리움 주소가 없습니다.');
  if(valid.length>BULK_MAX)throw fail(`한 번에 최대 ${BULK_MAX}개까지 확인할 수 있습니다.`);
  return {valid,invalid};
}

export async function createJob(pool,account,input,label=''){
  const {valid,invalid}=normalizeAddresses(input);
  const client=await pool.connect(),month=monthKey(),quota=effectiveQuota(account);
  try{
    await client.query('BEGIN');
    await client.query('INSERT INTO ieum_proof_usage(account_id,month,used) VALUES($1,$2,0) ON CONFLICT DO NOTHING',[account.id,month]);
    const used=Number((await client.query('SELECT used FROM ieum_proof_usage WHERE account_id=$1 AND month=$2 FOR UPDATE',[account.id,month])).rows[0].used);
    if(used+valid.length>quota)throw fail(`이번 달 사용 한도를 넘습니다. (남은 ${Math.max(0,quota-used)}건, 요청 ${valid.length}건)`,429);
    const id=randomUUID();
    await client.query('INSERT INTO ieum_quantum_jobs(id,account_id,total,label) VALUES($1,$2,$3,$4)',[id,account.id,valid.length,String(label||'').slice(0,80)]);
    for(let i=0;i<valid.length;i+=500){const part=valid.slice(i,i+500);
      await client.query('INSERT INTO ieum_quantum_items(job_id,idx,address) SELECT $1,i+$2,a FROM unnest($3::text[]) WITH ORDINALITY AS t(a,i)',[id,i-1,part]);}
    await client.query('UPDATE ieum_proof_usage SET used=used+$3 WHERE account_id=$1 AND month=$2',[account.id,month,valid.length]);
    await client.query('COMMIT');
    return {id,total:valid.length,invalid};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

const RISKS=['high','medium','low','none','unknown'];
async function finishJob(query,jobId){
  const job=(await query(`UPDATE ieum_quantum_jobs j SET status='done',finished_at=now(),
      done_count=(SELECT count(*) FROM ieum_quantum_items WHERE job_id=j.id AND (result IS NOT NULL OR error IS NOT NULL)),
      failed_count=(SELECT count(*) FROM ieum_quantum_items WHERE job_id=j.id AND error IS NOT NULL),
      summary=(SELECT coalesce(jsonb_object_agg(r,n),'{}'::jsonb) FROM (SELECT result->>'risk' r,count(*) n FROM ieum_quantum_items WHERE job_id=j.id AND result IS NOT NULL GROUP BY 1) s)
    WHERE id=$1 AND status<>'done' AND NOT EXISTS(SELECT 1 FROM ieum_quantum_items WHERE job_id=$1 AND result IS NULL AND error IS NULL) RETURNING *`,[jobId])).rows[0];
  // 끝내 확인하지 못한 주소는 사용량을 돌려줍니다.
  if(job?.failed_count)await query('UPDATE ieum_proof_usage SET used=GREATEST(0,used-$3) WHERE account_id=$1 AND month=$2',[job.account_id,monthKey(new Date(job.created_at)),job.failed_count]);
  return job;
}

// 한 번에 perTick개씩: 가장 오래된 작업부터. 실패하면 3번까지 다시 시도하고, 그래도 안 되면 오류로 남깁니다.
export async function processJobs({query,check,perTick=3}){
  const items=(await query(`SELECT i.job_id,i.idx,i.address,i.attempts FROM ieum_quantum_items i JOIN ieum_quantum_jobs j ON j.id=i.job_id
    WHERE j.status<>'done' AND i.result IS NULL AND i.error IS NULL ORDER BY j.created_at,i.idx LIMIT $1`,[perTick])).rows;
  const jobs=new Set();
  for(const it of items){
    jobs.add(it.job_id);
    try{
      const r=await check(it.address);
      const result={chain:r.chain,type:r.type,risk:r.risk,exposed:r.exposed,balance:r.balance,unit:r.unit,reasons:r.reasons,received:r.received??null,spent:r.spent??null,sent:r.sent??null};
      await query('UPDATE ieum_quantum_items SET result=$3,attempts=attempts+1,checked_at=now() WHERE job_id=$1 AND idx=$2',[it.job_id,it.idx,JSON.stringify(result)]);
    }catch(error){
      const last=it.attempts+1>=MAX_ATTEMPTS||error.status===400;
      await query('UPDATE ieum_quantum_items SET attempts=attempts+1,error=$3 WHERE job_id=$1 AND idx=$2',[it.job_id,it.idx,last?String(error.message||'확인 실패').slice(0,200):null]);
    }
  }
  for(const id of jobs){
    await query(`UPDATE ieum_quantum_jobs j SET status='running',done_count=(SELECT count(*) FROM ieum_quantum_items WHERE job_id=j.id AND (result IS NOT NULL OR error IS NOT NULL)) WHERE id=$1 AND status<>'done'`,[id]);
    await finishJob(query,id);
  }
  return items.length;
}

export async function jobView(query,id,accountId,{items=true}={}){
  const job=(await query('SELECT * FROM ieum_quantum_jobs WHERE id=$1 AND account_id=$2',[id,accountId])).rows[0];
  if(!job)return null;
  const view={id:job.id,status:job.status,label:job.label,total:job.total,done:job.done_count,failed:job.failed_count,
    summary:Object.fromEntries(RISKS.map(r=>[r,Number(job.summary?.[r]||0)])),createdAt:job.created_at,finishedAt:job.finished_at,
    expiresAt:new Date(new Date(job.created_at).getTime()+(job.report_paid_at?REPORT_KEEP_DAYS:KEEP_DAYS)*86400_000).toISOString(),
    reportPaid:!!job.report_paid_at,reportPrice:formatUsdt(reportPriceUnits(job.total))};
  if(items)view.items=(await query('SELECT idx,address,result,error FROM ieum_quantum_items WHERE job_id=$1 ORDER BY idx',[id])).rows
    .map(r=>({address:r.address,...(r.result||{}),error:r.error||null,pending:!r.result&&!r.error}));
  return view;
}
export async function jobsOf(query,accountId){
  return (await query('SELECT id,status,label,total,done_count,failed_count,summary,created_at,report_paid_at FROM ieum_quantum_jobs WHERE account_id=$1 ORDER BY created_at DESC LIMIT 20',[accountId])).rows
    .map(j=>({id:j.id,status:j.status,label:j.label,total:j.total,done:j.done_count,failed:j.failed_count,summary:j.summary,createdAt:j.created_at,reportPaid:!!j.report_paid_at,reportPrice:formatUsdt(reportPriceUnits(j.total))}));
}
const csvCell=v=>{const s=v==null?'':String(v);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;};
export function toCsv(view){
  const head=['address','chain','type','risk','exposed','balance','unit','received','spent','sent','reasons','error'];
  return [head.join(','),...view.items.map(i=>[i.address,i.chain,i.type,i.risk,i.exposed,i.balance,i.unit,i.received,i.spent,i.sent,(i.reasons||[]).join(' '),i.error].map(csvCell).join(','))].join('\n')+'\n';
}
// 보고서를 결제한 작업은 90일 보관합니다(1.0.0.67).
export const REPORT_KEEP_DAYS=90;
export const purgeOldJobs=query=>query(`DELETE FROM ieum_quantum_jobs WHERE created_at<now()-make_interval(days=>${KEEP_DAYS}) AND (report_paid_at IS NULL OR created_at<now()-make_interval(days=>${REPORT_KEEP_DAYS}))`);
