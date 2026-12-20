// 계약 로그에서 토큰(IEUM-20 = ERC-20)·NFT(IEUM-721 = ERC-721) 전송을 찾아 tokens·token_transfers에 넣는다.
import {Interface} from 'ethers';

export const TRANSFER_TOPIC='0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const ZERO='0x0000000000000000000000000000000000000000';
const META=new Interface(['function name() view returns (string)','function symbol() view returns (string)','function decimals() view returns (uint8)','function totalSupply() view returns (uint256)']);
const topicAddress=t=>`0x${String(t).slice(-40)}`.toLowerCase();

// 로그 하나를 전송으로 읽는다. 토큰이 아니면 null.
export function classifyLog(log){
  const topics=log?.topics||[];
  if(String(topics[0]||'').toLowerCase()!==TRANSFER_TOPIC)return null;
  const token=String(log.address||'').toLowerCase();if(!/^0x[0-9a-f]{40}$/.test(token))return null;
  if(topics.length===3){const data=String(log.data||'0x');if(data.length!==66)return null;return {standard:'IEUM-20',token,from:topicAddress(topics[1]),to:topicAddress(topics[2]),amount:BigInt(data).toString(),tokenId:null};}
  if(topics.length===4)return {standard:'IEUM-721',token,from:topicAddress(topics[1]),to:topicAddress(topics[2]),amount:'1',tokenId:BigInt(topics[3]).toString()};
  return null;
}

async function read(call,address,fn){
  try{const out=await call('eth_call',[{to:address,data:META.encodeFunctionData(fn)},'latest']);return META.decodeFunctionResult(fn,out)[0];}catch{return null;}
}

// 처음 보는 토큰이면 이름·기호·소수점을 읽어 등록하고, 총발행량은 매번 갱신한다.
export async function upsertToken(db,call,token,standard){
  const [name,symbol,decimals,supply]=await Promise.all([read(call,token,'name'),read(call,token,'symbol'),standard==='IEUM-20'?read(call,token,'decimals'):null,read(call,token,'totalSupply')]);
  await db.query(`INSERT INTO tokens(address,standard,name,symbol,decimals,total_supply,updated_at) VALUES($1,$2,$3,$4,$5,$6,now())
    ON CONFLICT(address) DO UPDATE SET name=COALESCE(EXCLUDED.name,tokens.name),symbol=COALESCE(EXCLUDED.symbol,tokens.symbol),
    decimals=COALESCE(EXCLUDED.decimals,tokens.decimals),total_supply=COALESCE(EXCLUDED.total_supply,tokens.total_supply),updated_at=now()`,
    [token,standard,name==null?null:String(name).slice(0,80),symbol==null?null:String(symbol).slice(0,24),decimals==null?null:Number(decimals),supply==null?null:supply.toString()]);
}

// 영수증의 로그를 훑어 전송을 기록한다. 기록한 수를 돌려준다.
export async function indexReceiptLogs(db,call,receipt,height){
  const seen=new Map();let n=0;
  for(const [i,log] of (receipt?.logs||[]).entries()){
    const t=classifyLog(log);if(!t)continue;
    if(!seen.has(t.token)){seen.set(t.token,true);await upsertToken(db,call,t.token,t.standard);}
    const logIndex=log.logIndex==null?i:Number(BigInt(log.logIndex));
    const r=await db.query(`INSERT INTO token_transfers(token_address,tx_hash,block_height,sender,recipient,token_id,amount,log_index)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(tx_hash,log_index) DO NOTHING`,
      [t.token,receipt.transactionHash,height,t.from,t.to,t.tokenId,t.amount,logIndex]);
    n+=r.rowCount||0;
  }
  return n;
}

// 목록용 통계: 전송 수, 보유자 수(IEUM-20은 잔액>0인 주소, IEUM-721은 현재 소유자), NFT 개수.
export const TOKEN_LIST_SQL=`
WITH t AS (SELECT * FROM tokens WHERE standard = ANY($1::text[])),
tr AS (SELECT token_address,count(*)::int transfers,max(block_height) last_height FROM token_transfers WHERE token_address IN (SELECT address FROM t) GROUP BY token_address),
bal AS (SELECT token_address,a,sum(v) s FROM (
  SELECT token_address,recipient a,amount v FROM token_transfers WHERE token_id IS NULL AND token_address IN (SELECT address FROM t)
  UNION ALL SELECT token_address,sender,-amount FROM token_transfers WHERE token_id IS NULL AND token_address IN (SELECT address FROM t)) x
  WHERE a<>'${ZERO}' GROUP BY token_address,a),
own AS (SELECT DISTINCT ON (token_address,token_id) token_address,token_id,recipient FROM token_transfers
  WHERE token_id IS NOT NULL AND token_address IN (SELECT address FROM t) ORDER BY token_address,token_id,block_height DESC,log_index DESC),
h AS (SELECT token_address,count(*)::int holders FROM bal WHERE s>0 GROUP BY token_address
  UNION ALL SELECT token_address,count(DISTINCT recipient)::int FROM own WHERE recipient<>'${ZERO}' GROUP BY token_address),
items AS (SELECT token_address,count(*)::int items FROM own WHERE recipient<>'${ZERO}' GROUP BY token_address)
SELECT t.address,t.standard,t.name,t.symbol,t.decimals,t.total_supply::text,t.verified,
  coalesce(tr.transfers,0) transfers,tr.last_height,coalesce(h.holders,0) holders,coalesce(items.items,0) items
FROM t LEFT JOIN tr ON tr.token_address=t.address LEFT JOIN h ON h.token_address=t.address LEFT JOIN items ON items.token_address=t.address
ORDER BY t.verified DESC,coalesce(tr.transfers,0) DESC,t.name NULLS LAST LIMIT $2 OFFSET $3`;
