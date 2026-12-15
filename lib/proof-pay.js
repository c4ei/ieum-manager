// 공증 API USDT 결제(1.0.0.59). 서버는 받는 주소만 알고 키는 없습니다.
// 주문마다 끝자리가 다른 금액을 만들고, Polygon·Tron에서 그 주소로 들어온 USDT 송금을 읽어 금액으로 주문을 찾습니다.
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

export async function createOrder(query,account,{plan,months,network},cfg){
  months=Number(months);
  if(!MONTHS.includes(months))throw Object.assign(new Error('결제 기간은 1·3·6·12개월 중에서 고르세요.'),{status:400});
  if(!NETWORKS.includes(network)||!cfg[network]?.enabled)throw Object.assign(new Error('지금 받을 수 없는 결제 네트워크입니다.'),{status:400});
  const base=priceUnits(plan,months);
  await query("UPDATE ieum_proof_orders SET status='cancelled' WHERE account_id=$1 AND status='pending'",[account.id]);
  for(let i=0;i<30;i++){
    const amount=base+BigInt(randomInt(1,1000))*100n;
    try{
      const row=(await query(`INSERT INTO ieum_proof_orders(id,account_id,plan,months,network,pay_to,amount_units,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,now()+make_interval(mins=>$8)) RETURNING *`,[randomUUID(),account.id,plan,months,network,cfg[network].address,amount.toString(),ORDER_MINUTES])).rows[0];
      return orderView(row);
    }catch(error){if(error.code!=='23505')throw error;}
  }
  throw Object.assign(new Error('주문이 많아 금액을 정하지 못했어요. 잠시 후 다시 시도하세요.'),{status:503});
}
export function orderView(row){
  if(!row)return null;
  return {id:row.id,plan:row.plan,planName:planOf(row.plan).name,months:row.months,network:row.network,networkLabel:USDT[row.network].label,
    token:USDT[row.network].contract,payTo:row.pay_to,amount:formatUsdt(row.amount_units),status:row.status,txHash:row.tx_hash,
    txUrl:row.tx_hash?USDT[row.network].explorer+row.tx_hash:null,createdAt:row.created_at,expiresAt:row.expires_at,paidAt:row.paid_at};
}
export const expireOrders=query=>query("UPDATE ieum_proof_orders SET status='expired' WHERE status='pending' AND expires_at<now()");

// 받은 송금 1건을 장부에 넣고 금액이 맞는 주문이 있으면 요금제를 켭니다. 같은 송금은 한 번만 처리됩니다.
export async function applyPayment(pool,p){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const ins=await client.query(`INSERT INTO ieum_proof_payments(network,tx_hash,log_index,from_address,amount_units,block_ref)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING tx_hash`,[p.network,p.txHash,p.logIndex||0,p.from,String(p.amount),String(p.block??'')]);
    if(!ins.rowCount){await client.query('ROLLBACK');return {status:'duplicate'};}
    // 기다리는 주문을 먼저, 없으면 늦게 들어온 송금(만료 후 24시간 안)도 받아 줍니다.
    const order=(await client.query(`SELECT * FROM ieum_proof_orders WHERE network=$1 AND amount_units=$2 AND lower(pay_to)=lower($3)
      AND (status='pending' OR (status IN ('expired','cancelled') AND expires_at>now()-make_interval(hours=>$4)))
      ORDER BY (status='pending') DESC,created_at DESC LIMIT 1 FOR UPDATE`,[p.network,String(p.amount),p.to,LATE_HOURS])).rows[0];
    if(!order){await client.query("UPDATE ieum_proof_payments SET note='금액이 맞는 주문 없음' WHERE network=$1 AND tx_hash=$2 AND log_index=$3",[p.network,p.txHash,p.logIndex||0]);await client.query('COMMIT');return {status:'unmatched'};}
    await client.query("UPDATE ieum_proof_orders SET status='paid',tx_hash=$2,paid_at=now() WHERE id=$1",[order.id,p.txHash]);
    await client.query('UPDATE ieum_proof_payments SET order_id=$4 WHERE network=$1 AND tx_hash=$2 AND log_index=$3',[p.network,p.txHash,p.logIndex||0,order.id]);
    const plan=planOf(order.plan);
    // 같은 요금제를 이어 사면 남은 기간 뒤에 붙이고, 다른 요금제면 지금부터 새로 셉니다.
    await client.query(`UPDATE ieum_proof_accounts SET plan=$2,monthly_quota=$3,
      plan_until=(CASE WHEN plan=$2 AND plan_until>now() THEN plan_until ELSE now() END)+make_interval(days=>30*$4),updated_at=now() WHERE id=$1`,[order.account_id,plan.id,plan.monthlyQuota,order.months]);
    await client.query('COMMIT');return {status:'paid',orderId:order.id,accountId:order.account_id,plan:plan.id};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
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
