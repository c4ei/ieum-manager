// 공증 API USDT 결제(1.0.0.59). 서버는 받는 주소만 알고 키는 없습니다.
// 주문마다 끝자리가 다른 금액을 만들고, Polygon·Tron에서 그 주소로 들어온 USDT 송금을 읽어 금액으로 주문을 찾습니다.
import {recordEvent} from './funnel.js';
import {createHash,randomInt,randomUUID} from 'node:crypto';
import {getAddress,isAddress,zeroPadValue} from 'ethers';
import {planOf} from './proof-service.js';

export const USDT={
  polygon:{contract:'0xc2132d05d31c914a87c6611c10748aeb04b58e8f',decimals:6,label:'Polygon (USDT)',explorer:'https://polygonscan.com/tx/'},
  tron:{contract:'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',decimals:6,label:'Tron (USDT TRC-20)',explorer:'https://tronscan.org/#/transaction/'},
};
export const NETWORKS=Object.keys(USDT);
export const MONTHS=[1,3,6,12];
export const ORDER_MINUTES=60;
export const LATE_HOURS=24;
const TRANSFER_TOPIC='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const UNIT=1_000_000n;

const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Decode(text){
  let n=0n;for(const c of text){const i=B58.indexOf(c);if(i<0)return null;n=n*58n+BigInt(i);}
  let hex=n.toString(16);if(hex.length%2)hex='0'+hex;
  const lead=text.match(/^1*/)[0].length;return Buffer.concat([Buffer.alloc(lead),Buffer.from(hex,'hex')]);
}
const sha=b=>createHash('sha256').update(b).digest();
export function isTronAddress(text){
  if(!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(String(text||'')))return false;
  const raw=base58Decode(text);if(!raw||raw.length!==25||raw[0]!==0x41)return false;
  return sha(sha(raw.subarray(0,21))).subarray(0,4).equals(raw.subarray(21));
}
export const units=amount=>BigInt(Math.round(Number(amount)*1e6));
export function formatUsdt(value){const v=BigInt(value);const frac=(v%UNIT).toString().padStart(6,'0').replace(/0+$/,'');return `${v/UNIT}${frac?'.'+frac:''}`;}

// 환경 변수에서 결제 설정을 읽습니다. 주소가 비어 있으면 그 네트워크는 꺼집니다.
export function payConfig(env=process.env){
  const polygon=String(env.IEUM_PAY_POLYGON_ADDRESS||'').trim(),tron=String(env.IEUM_PAY_TRON_ADDRESS||'').trim();
  return {
    // 무료 공개 RPC는 eth_getLogs 범위가 작습니다(drpc 100, 1rpc 50블록). 쉼표로 여러 개를 주면 앞에서부터 쓰고, 실패하면 다음 것으로 넘어갑니다.
    polygon:{enabled:isAddress(polygon),address:isAddress(polygon)?getAddress(polygon):'',
      rpcs:String(env.IEUM_PAY_POLYGON_RPC||'https://polygon.drpc.org,https://1rpc.io/matic').split(',').map(x=>x.trim()).filter(Boolean),
      confirmations:Number(env.IEUM_PAY_POLYGON_CONFIRMATIONS||30),span:Math.max(1,Number(env.IEUM_PAY_POLYGON_SPAN||50)),maxChunks:Math.max(1,Number(env.IEUM_PAY_POLYGON_CHUNKS||8))},
    tron:{enabled:isTronAddress(tron),address:isTronAddress(tron)?tron:'',api:(env.IEUM_PAY_TRON_API||'https://api.trongrid.io').replace(/\/+$/,''),apiKey:env.IEUM_PAY_TRON_API_KEY||''},
  };
}
export const payNetworks=cfg=>NETWORKS.filter(n=>cfg[n].enabled);

// 주문 금액 = 요금제 가격 × 개월 + 끝자리(0.0001~0.0999 USDT). 끝자리로 누가 보냈는지 가립니다.
export function priceUnits(planId,months){const plan=planOf(planId);if(plan.id!==planId||!plan.priceUsdt)throw Object.assign(new Error('결제할 수 없는 요금제입니다.'),{status:400});return units(plan.priceUsdt)*BigInt(months);}
export const TOLERANCE_UNITS=2_000_000n,TOLERANCE_PERCENT=5n;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});

// 같은 네트워크에서 기다리는 주문과 겹치지 않는 끝자리 금액을 고릅니다.
async function uniqueAmount(q,network,base,exceptId=null){
  for(let i=0;i<30;i++){
    const amount=base+BigInt(randomInt(1,1000))*100n;
    const taken=(await q("SELECT 1 FROM ieum_proof_orders WHERE network=$1 AND amount_units=$2 AND status='pending' AND id IS DISTINCT FROM $3::uuid",[network,amount.toString(),exceptId])).rowCount;
    if(!taken)return amount;
  }
  throw fail('주문이 많아 금액을 정하지 못했어요. 잠시 후 다시 시도하세요.',503);
}

export async function createOrder(query,account,{plan,months,network},cfg){
  months=Number(months);
  if(!MONTHS.includes(months))throw fail('결제 기간은 1·3·6·12개월 중에서 고르세요.');
  if(!NETWORKS.includes(network)||!cfg[network]?.enabled)throw fail('지금 받을 수 없는 결제 네트워크입니다.');
  const price=priceUnits(plan,months);
  await query("UPDATE ieum_proof_orders SET status='cancelled' WHERE account_id=$1 AND status='pending'",[account.id]);
  // 잔액이 있으면 모자란 만큼만 보내게 합니다.
  const balance=BigInt((await query('SELECT balance_units FROM ieum_proof_accounts WHERE id=$1',[account.id])).rows[0]?.balance_units||0);
  const due=price>balance?price-balance:0n;
  if(!due)throw fail('잔액이 충분해요. "잔액으로 결제"를 눌러 주세요.');
  for(let i=0;i<5;i++){
    const amount=await uniqueAmount(query,network,due);
    try{
      const row=(await query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,now()+make_interval(mins=>$9)) RETURNING *`,[randomUUID(),account.id,plan,months,network,cfg[network].address,amount.toString(),price.toString(),ORDER_MINUTES])).rows[0];
      return orderView(row);
    }catch(error){if(error.code!=='23505')throw error;}
  }
  throw fail('주문이 많아 금액을 정하지 못했어요. 잠시 후 다시 시도하세요.',503);
}
// 양자 위험 보고서(1.0.0.67): 끝난 일괄 확인 작업 하나를 PDF 보고서로. 주소 수에 따라 가격이 정해집니다.
export const REPORT_PLAN='qreport';
// 계약 배포 검토(19 USDT)와 쉬운 사유·해결안(200 USDT). 주문은 review_id로 검토 신청에 묶입니다.
export const REVIEW_PLAN='creview',ADVICE_PLAN='cadvice';
export const REVIEW_PRICES={[REVIEW_PLAN]:19,[ADVICE_PLAN]:200};
const ITEM_NAMES={[REPORT_PLAN]:'양자 위험 보고서',[REVIEW_PLAN]:'계약 배포 검토',[ADVICE_PLAN]:'검토 사유·해결안'};
export const REPORT_TIERS=[{max:100,usdt:5},{max:1000,usdt:15},{max:5000,usdt:39}];
export function reportPriceUnits(total){const tier=REPORT_TIERS.find(t=>Number(total)<=t.max)||REPORT_TIERS.at(-1);return units(tier.usdt);}

async function jobForReport(q,account,jobId){
  const job=(await q('SELECT id,status,total,report_paid_at FROM ieum_quantum_jobs WHERE id=$1 AND account_id=$2',[jobId,account.id])).rows[0];
  if(!job)throw fail('없는 작업입니다.',404);
  if(job.status!=='done')throw fail('확인이 끝난 작업만 보고서로 만들 수 있어요.');
  return job;
}

// 보고서 주문: 네트워크(polygon·tron)로 보내거나, 잔액이 충분하면 잔액으로 바로 결제합니다.
export async function createReportOrder(pool,account,{jobId,network},cfg){
  const job=await jobForReport((s,v)=>pool.query(s,v),account,jobId);
  if(job.report_paid_at)return {paid:true};
  const price=reportPriceUnits(job.total);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const balance=BigInt((await client.query('SELECT balance_units FROM ieum_proof_accounts WHERE id=$1 FOR UPDATE',[account.id])).rows[0]?.balance_units||0);
    if(network==='balance'||balance>=price){
      if(balance<price)throw fail(`잔액이 모자라요. (잔액 ${formatUsdt(balance)} USDT, 필요 ${formatUsdt(price)} USDT)`);
      const row=(await client.query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at,job_id)
        VALUES($1,$2,$3,1,'balance','',$4,$4,now(),$5) RETURNING *`,[randomUUID(),account.id,REPORT_PLAN,price.toString(),job.id])).rows[0];
      await settleOrder(client,row,null);
      await client.query('COMMIT');
      return {paid:true,order:orderView((await pool.query('SELECT * FROM ieum_proof_orders WHERE id=$1',[row.id])).rows[0])};
    }
    if(!NETWORKS.includes(network)||!cfg[network]?.enabled)throw fail('지금 받을 수 없는 결제 네트워크입니다.');
    await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE account_id=$1 AND status='pending'",[account.id]);
    const amount=await uniqueAmount((s,v)=>client.query(s,v),network,price-balance);
    const row=(await client.query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at,job_id)
      VALUES($1,$2,$3,1,$4,$5,$6,$7,now()+make_interval(mins=>$8),$9) RETURNING *`,[randomUUID(),account.id,REPORT_PLAN,network,cfg[network].address,amount.toString(),price.toString(),ORDER_MINUTES,job.id])).rows[0];
    await client.query('COMMIT');
    return {paid:false,order:orderView(row)};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

// 계약 검토·해결안 주문: 보고서 주문과 같은 흐름(잔액이 충분하면 바로 결제, 아니면 polygon·tron 송금 주문).
export async function createReviewOrder(pool,account,{reviewId,kind,network},cfg){
  const plan=kind==='advice'?ADVICE_PLAN:REVIEW_PLAN,price=units(REVIEW_PRICES[plan]);
  const r=(await pool.query('SELECT id,status,advice_status FROM ieum_contract_reviews WHERE id=$1 AND account_id=$2',[reviewId,account.id])).rows[0];
  if(!r)throw fail('없는 검토 신청입니다.',404);
  if(plan===REVIEW_PLAN&&r.status!=='unpaid')throw fail(r.status==='rejected'?'반려된 신청은 다시 결제할 수 없어요. 고친 코드로 새로 신청해 주세요.':'이미 결제한 검토예요.');
  if(plan===ADVICE_PLAN&&(r.status!=='rejected'||(r.advice_status&&r.advice_status!=='unpaid')))throw fail('해결안은 반려된 검토에서 한 번만 신청할 수 있어요.');
  if(plan===ADVICE_PLAN&&!r.advice_status)await pool.query("UPDATE ieum_contract_reviews SET advice_status='unpaid' WHERE id=$1",[r.id]);
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const balance=BigInt((await client.query('SELECT balance_units FROM ieum_proof_accounts WHERE id=$1 FOR UPDATE',[account.id])).rows[0]?.balance_units||0);
    if(network==='balance'||balance>=price){
      if(balance<price)throw fail(`잔액이 모자라요. (잔액 ${formatUsdt(balance)} USDT, 필요 ${formatUsdt(price)} USDT)`);
      const row=(await client.query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at,review_id)
        VALUES($1,$2,$3,1,'balance','',$4,$4,now(),$5) RETURNING *`,[randomUUID(),account.id,plan,price.toString(),r.id])).rows[0];
      await settleOrder(client,row,null);
      await client.query('COMMIT');
      return {paid:true,order:orderView((await pool.query('SELECT * FROM ieum_proof_orders WHERE id=$1',[row.id])).rows[0])};
    }
    if(!NETWORKS.includes(network)||!cfg[network]?.enabled)throw fail('지금 받을 수 없는 결제 네트워크입니다.');
    await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE account_id=$1 AND status='pending'",[account.id]);
    const amount=await uniqueAmount((s,v)=>client.query(s,v),network,price-balance);
    const row=(await client.query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at,review_id)
      VALUES($1,$2,$3,1,$4,$5,$6,$7,now()+make_interval(mins=>$8),$9) RETURNING *`,[randomUUID(),account.id,plan,network,cfg[network].address,amount.toString(),price.toString(),ORDER_MINUTES,r.id])).rows[0];
    await client.query('COMMIT');
    return {paid:false,order:orderView(row)};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

// 지갑 앱 QR용 결제 주소. Polygon은 EIP-681(토큰 transfer), Tron은 받는 주소만(지갑마다 금액 지원이 달라서).
export function payUri(row){
  if(row.network==='polygon')return `ethereum:${USDT.polygon.contract}@137/transfer?address=${row.pay_to}&uint256=${row.amount_units}`;
  if(row.network==='tron')return row.pay_to;
  return '';
}
export function orderView(row){
  if(!row)return null;const net=USDT[row.network];
  return {id:row.id,plan:row.plan,planName:ITEM_NAMES[row.plan]||planOf(row.plan).name,jobId:row.job_id||null,reviewId:row.review_id||null,months:row.months,network:row.network,networkLabel:net?.label||'잔액',
    token:net?.contract||null,payTo:row.pay_to,amount:formatUsdt(row.amount_units),amountUnits:String(row.amount_units),price:formatUsdt(row.price_units??row.amount_units),
    uri:payUri(row),status:row.status,txHash:row.tx_hash,txUrl:row.tx_hash&&net?net.explorer+row.tx_hash:null,createdAt:row.created_at,expiresAt:row.expires_at,paidAt:row.paid_at};
}
export const expireOrders=query=>query("UPDATE ieum_proof_orders SET status='expired' WHERE status='pending' AND expires_at<now()");

async function ledger(client,accountId,delta,reason,ref,note=''){
  const row=(await client.query('UPDATE ieum_proof_accounts SET balance_units=balance_units+$2,updated_at=now() WHERE id=$1 RETURNING balance_units',[accountId,delta.toString()])).rows[0];
  if(!row)throw new Error('없는 계정입니다.');
  await client.query('INSERT INTO ieum_proof_ledger(id,account_id,delta_units,balance_after,reason,ref,note) VALUES($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),accountId,delta.toString(),row.balance_units,reason,String(ref),note]);
  return BigInt(row.balance_units);
}
// 같은 요금제를 이어 사면 남은 기한 뒤에 붙이고, 다른 요금제면 지금부터 셉니다.
async function activatePlan(client,accountId,planId,months){
  const plan=planOf(planId);
  await client.query(`UPDATE ieum_proof_accounts SET plan=$2,monthly_quota=$3,
    plan_until=(CASE WHEN plan=$2 AND plan_until>now() THEN plan_until ELSE now() END)+make_interval(days=>30*$4),updated_at=now() WHERE id=$1`,[accountId,plan.id,plan.monthlyQuota,months]);
}
// 계정 잔액으로 주문을 채웁니다. 모자라면 남은 금액(+새 끝자리)으로 주문 금액을 바꾸고 60분 더 기다립니다.
async function settleOrder(client,order,txHash){
  const acct=(await client.query('SELECT balance_units FROM ieum_proof_accounts WHERE id=$1 FOR UPDATE',[order.account_id])).rows[0];
  const balance=BigInt(acct.balance_units),price=BigInt(order.price_units??order.amount_units);
  if(balance>=price){
    const report=order.plan===REPORT_PLAN,item=ITEM_NAMES[order.plan];
    await ledger(client,order.account_id,-price,report?'report':item?order.plan:'plan',order.id,item||`${order.plan} ${order.months}개월`);
    await client.query("UPDATE ieum_proof_orders SET status='paid',tx_hash=coalesce($2,tx_hash),paid_at=now() WHERE id=$1",[order.id,txHash]);
    if(report){await client.query('UPDATE ieum_quantum_jobs SET report_paid_at=coalesce(report_paid_at,now()) WHERE id=$1',[order.job_id]);
      // 같은 보고서의 다른 기다리는 주문은 닫아 두 번 내지 않게 합니다.
      await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE job_id=$1 AND status='pending' AND id<>$2",[order.job_id,order.id]);}
    else if(order.plan===REVIEW_PLAN){await client.query("UPDATE ieum_contract_reviews SET status='waiting',paid_at=now() WHERE id=$1 AND status='unpaid'",[order.review_id]);
      await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE review_id=$1 AND plan=$2 AND status='pending' AND id<>$3",[order.review_id,REVIEW_PLAN,order.id]);}
    else if(order.plan===ADVICE_PLAN){await client.query("UPDATE ieum_contract_reviews SET advice_status='waiting',advice_paid_at=now() WHERE id=$1 AND advice_status='unpaid'",[order.review_id]);
      await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE review_id=$1 AND plan=$2 AND status='pending' AND id<>$3",[order.review_id,ADVICE_PLAN,order.id]);}
    else await activatePlan(client,order.account_id,order.plan,order.months);
    // 사용 흐름 측정: 결제 1건(계정이 처음 들어온 출처로). 측정 실패가 결제를 막지 않게 따로 처리합니다.
    try{await client.query('SAVEPOINT funnel');const src=(await client.query('SELECT source FROM ieum_proof_accounts WHERE id=$1',[order.account_id])).rows[0]?.source||'direct';
      await recordEvent((q,v)=>client.query(q,v),{event:'paid',source:src,page:report?'report':item?order.plan:'plan'});await client.query('RELEASE SAVEPOINT funnel');}
    catch{await client.query('ROLLBACK TO SAVEPOINT funnel').catch(()=>{});}
    return {status:'paid',orderId:order.id,accountId:order.account_id,plan:order.plan};
  }
  const amount=await uniqueAmount((s,v)=>client.query(s,v),order.network,price-balance,order.id);
  await client.query("UPDATE ieum_proof_orders SET status='cancelled' WHERE account_id=$1 AND status='pending' AND id<>$2",[order.account_id,order.id]);
  await client.query("UPDATE ieum_proof_orders SET status='pending',amount_units=$2,expires_at=now()+make_interval(mins=>$3) WHERE id=$1",[order.id,amount.toString(),ORDER_MINUTES]);
  return {status:'partial',orderId:order.id,accountId:order.account_id,due:formatUsdt(amount)};
}

// 받은 송금 1건: 장부에 넣고, 주문을 찾으면 그 계정 잔액에 더한 뒤 주문을 채웁니다. 같은 송금은 한 번만 처리됩니다.
// 1) 금액이 딱 맞는 주문(기다리는 것 먼저, 없으면 24시간 안에 끝난 것) 2) 없으면 ±5%(최소 2 USDT) 안의 주문이 한 계정뿐일 때 그 주문.
export async function applyPayment(pool,p){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const ins=await client.query(`INSERT INTO ieum_proof_payments(network,tx_hash,log_index,from_address,amount_units,block_ref)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING tx_hash`,[p.network,p.txHash,p.logIndex||0,p.from,String(p.amount),String(p.block??'')]);
    if(!ins.rowCount){await client.query('ROLLBACK');return {status:'duplicate'};}
    const key=[p.network,p.txHash,p.logIndex||0],amount=BigInt(p.amount);
    const window=`network=$1 AND lower(pay_to)=lower($2) AND (status='pending' OR (status IN ('expired','cancelled') AND expires_at>now()-make_interval(hours=>${LATE_HOURS})))`;
    let order=(await client.query(`SELECT * FROM ieum_proof_orders WHERE ${window} AND amount_units=$3 ORDER BY (status='pending') DESC,created_at DESC LIMIT 1 FOR UPDATE`,[p.network,p.to,amount.toString()])).rows[0],how='exact';
    if(!order){
      const near=(await client.query(`SELECT * FROM ieum_proof_orders WHERE ${window} ORDER BY (status='pending') DESC,created_at DESC`,[p.network,p.to])).rows
        .filter(o=>{const want=BigInt(o.amount_units),diff=amount>want?amount-want:want-amount,limit=want*TOLERANCE_PERCENT/100n;return diff<=(limit>TOLERANCE_UNITS?limit:TOLERANCE_UNITS);});
      const owners=new Set(near.map(o=>o.account_id));
      if(owners.size===1){order=near[0];how='near';}
    }
    if(!order){await client.query("UPDATE ieum_proof_payments SET note='주문을 찾지 못함' WHERE network=$1 AND tx_hash=$2 AND log_index=$3",key);await client.query('COMMIT');return {status:'unmatched'};}
    await client.query('UPDATE ieum_proof_payments SET order_id=$4,account_id=$5,note=$6 WHERE network=$1 AND tx_hash=$2 AND log_index=$3',[...key,order.id,order.account_id,how==='exact'?'':'금액 차이 허용으로 주문 연결']);
    await ledger(client,order.account_id,amount,'deposit',`${p.network}:${p.txHash}`);
    const result=await settleOrder(client,order,p.txHash);
    await client.query('COMMIT');return {...result,how};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

// 잔액으로 바로 결제합니다(온체인 송금 없음).
export async function payWithBalance(pool,account,{plan,months}){
  months=Number(months);if(!MONTHS.includes(months))throw fail('결제 기간은 1·3·6·12개월 중에서 고르세요.');
  const price=priceUnits(plan,months);const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const balance=BigInt((await client.query('SELECT balance_units FROM ieum_proof_accounts WHERE id=$1 FOR UPDATE',[account.id])).rows[0].balance_units);
    if(balance<price)throw fail(`잔액이 모자라요. (잔액 ${formatUsdt(balance)} USDT, 필요 ${formatUsdt(price)} USDT)`);
    const row=(await client.query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,price_units,expires_at)
      VALUES($1,$2,$3,$4,'balance','',$5,$5,now()) RETURNING *`,[randomUUID(),account.id,plan,months,price.toString()])).rows[0];
    await settleOrder(client,row,null);
    await client.query('COMMIT');
    return orderView((await pool.query('SELECT * FROM ieum_proof_orders WHERE id=$1',[row.id])).rows[0]);
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}

// 관리자: 주인을 못 찾은 입금을 계정에 넣습니다. 그 계정에 기다리는 주문이 있으면 이어서 채웁니다.
export async function assignPayment(pool,{network,txHash,logIndex=0,accountId}){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const pay=(await client.query('SELECT * FROM ieum_proof_payments WHERE network=$1 AND tx_hash=$2 AND log_index=$3 FOR UPDATE',[network,txHash,logIndex])).rows[0];
    if(!pay)throw fail('없는 입금입니다.',404);if(pay.account_id||pay.order_id)throw fail('이미 계정에 들어간 입금입니다.');
    const order=(await client.query("SELECT * FROM ieum_proof_orders WHERE account_id=$1 AND status='pending' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",[accountId])).rows[0];
    await client.query("UPDATE ieum_proof_payments SET account_id=$4,order_id=$5,note='관리자가 계정에 넣음' WHERE network=$1 AND tx_hash=$2 AND log_index=$3",[network,txHash,logIndex,accountId,order?.id||null]);
    const balance=await ledger(client,accountId,BigInt(pay.amount_units),'deposit',`${network}:${txHash}`,'관리자 수동');
    const result=order?await settleOrder(client,order,txHash):{status:'credited'};
    await client.query('COMMIT');return {...result,balance:formatUsdt(balance)};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
}
export async function ledgerOf(query,accountId){
  return (await query('SELECT delta_units,balance_after,reason,ref,note,created_at FROM ieum_proof_ledger WHERE account_id=$1 ORDER BY created_at DESC LIMIT 10',[accountId])).rows
    .map(r=>({delta:formatUsdt(BigInt(r.delta_units)<0n?-BigInt(r.delta_units):BigInt(r.delta_units)),sign:BigInt(r.delta_units)<0n?'-':'+',balance:formatUsdt(r.balance_after),reason:r.reason,note:r.note,at:r.created_at}));
}

async function getCursor(query,network){return (await query('SELECT cursor FROM ieum_proof_pay_state WHERE network=$1',[network])).rows[0]?.cursor??null;}
const setCursor=(query,network,cursor)=>query(`INSERT INTO ieum_proof_pay_state(network,cursor) VALUES($1,$2)
  ON CONFLICT(network) DO UPDATE SET cursor=EXCLUDED.cursor,updated_at=now()`,[network,String(cursor)]);

async function jsonRpc(fetchFn,url,method,params){
  const r=await fetchFn(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(15000)});
  const body=await r.json();if(body.error)throw new Error(`${method}: ${body.error.message||'오류'}`);return body.result;
}

// 여러 RPC 중 앞에서부터 시도합니다. 하나가 실패하면 다음 것으로.
async function polygonRpc(fetchFn,c,method,params){
  let last;for(const url of c.rpcs){try{return await jsonRpc(fetchFn,url,method,params);}catch(error){last=error;}}
  throw last||new Error('Polygon RPC가 없습니다.');
}
// Polygon: 확정 깊이(confirmations)를 지난 블록까지 Transfer(to=받는 주소) 로그를 span 블록씩 읽습니다.
// 한 번에 최대 maxChunks 조각까지 읽어 밀린 블록을 따라잡고, 처음에는 최근 200블록부터 봅니다.
export async function scanPolygon({query,pool,cfg,fetchFn=fetch,apply=applyPayment}){
  const c=cfg.polygon;if(!c.enabled)return {skipped:true};
  const latest=Number(BigInt(await polygonRpc(fetchFn,c,'eth_blockNumber',[]))),safe=latest-c.confirmations;
  const saved=await getCursor(query,'polygon');const start=saved===null?Math.max(0,safe-200):Number(saved)+1;
  let from=start,to=start-1;const results=[];
  for(let i=0;i<c.maxChunks&&from<=safe;i++){
    to=Math.min(safe,from+c.span-1);
    const logs=await polygonRpc(fetchFn,c,'eth_getLogs',[{address:USDT.polygon.contract,fromBlock:'0x'+from.toString(16),toBlock:'0x'+to.toString(16),
      topics:[TRANSFER_TOPIC,null,zeroPadValue(c.address.toLowerCase(),32)]}]);
    for(const log of logs||[]){
      if(log.removed||String(log.address).toLowerCase()!==USDT.polygon.contract)continue;
      results.push(await apply(pool,{network:'polygon',txHash:String(log.transactionHash).toLowerCase(),logIndex:Number(BigInt(log.logIndex)),
        from:getAddress('0x'+String(log.topics[1]).slice(-40)),to:c.address,amount:BigInt(log.data),block:Number(BigInt(log.blockNumber))}));
    }
    await setCursor(query,'polygon',to);from=to+1;
  }
  return {from:start,to:Math.max(to,start-1),behind:Math.max(0,safe-to),found:results.length,results};
}

// Tron: TronGrid의 확정된 TRC-20 입금 목록을 시각 순으로 읽습니다. 처음에는 최근 1시간부터.
export async function scanTron({query,pool,cfg,fetchFn=fetch,now=Date.now(),apply=applyPayment}){
  const c=cfg.tron;if(!c.enabled)return {skipped:true};
  const saved=await getCursor(query,'tron');const min=saved===null?now-3600_000:Number(saved)+1;
  const url=`${c.api}/v1/accounts/${c.address}/transactions/trc20?only_to=true&only_confirmed=true&limit=200&order_by=block_timestamp,asc&contract_address=${USDT.tron.contract}&min_timestamp=${min}`;
  const r=await fetchFn(url,{headers:c.apiKey?{'TRON-PRO-API-KEY':c.apiKey}:{},signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error(`TronGrid ${r.status}`);
  const body=await r.json();if(body.success===false)throw new Error('TronGrid 응답 오류');
  let cursor=saved===null?min-1:Number(saved);const results=[];
  for(const t of body.data||[]){
    cursor=Math.max(cursor,Number(t.block_timestamp)||0);
    if(t.to!==c.address||t.token_info?.address!==USDT.tron.contract||(t.type&&t.type!=='Transfer'))continue;
    results.push(await apply(pool,{network:'tron',txHash:String(t.transaction_id).toLowerCase(),logIndex:0,from:String(t.from),to:c.address,amount:BigInt(t.value),block:t.block_timestamp}));
  }
  await setCursor(query,'tron',cursor);return {from:min,to:cursor,found:results.length,results};
}
