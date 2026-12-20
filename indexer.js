import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pool,query} from './lib/db.js';
import {rpc,hexToBigInt,toNumber} from './lib/rpc.js';
import {selectIndexingQuorum} from './lib/quorum.js';
import {applyPolicy,loadPolicy} from './lib/admin-policy.js';
import {actualTransactionFee} from './lib/transaction-fee.js';
import {NODE_STATUS_MS,diffBalances,isDue,shouldRefreshBalances,transactionRecipient} from './lib/indexer-sync.js';
import {indexReceiptLogs} from './lib/token-index.js';

const root = new URL('.', import.meta.url).pathname;
const config = JSON.parse(await readFile(process.env.IEUM_MANAGER_CONFIG || join(root,'config.json'),'utf8'));
const interval = Number(process.env.INDEX_INTERVAL_MS || 3000);
const confirmations = Number(process.env.INDEX_CONFIRMATIONS || 0);
let stopping = false;
const balanceCache = new Map(); let lastTip = null, lastBalanceAt = 0, lastNodesAt = 0;

async function indexingQuorum() {
  const policy=await loadPolicy();const eligibleNodes=applyPolicy(config.nodes,policy).filter(node=>!node.admin.blocked);
  const observations=await Promise.all(eligibleNodes.map(async node=>{
    try {
      const [identity,finalized]=await Promise.all([rpc(node.rpcUrl,'ieum_networkIdentity'),rpc(node.rpcUrl,'ieum_finalizedBlock')]);
      const height=Number(finalized.result.height);
      const block=(await rpc(node.rpcUrl,'eth_getBlockByNumber',[`0x${height.toString(16)}`,false],10000)).result;
      if (!block?.hash) throw new Error('finalized block not found');
      return {node,online:true,identity:identity.result,finalized:{height,hash:block.hash}};
    } catch (error) { return {node,online:false,error:error.message}; }
  }));
  const expectedChainId=Number(config.expectedChainId ?? 21004);
  const expectedGenesis=String(config.expectedGenesisHash || '0x4c7eded0f04919fd9b7906f8570fb58f655bd442e95ade730e0a655990fff4ee').toLowerCase();
  const eligible=observations.filter(item=>!item.online || (item.identity.chainId===expectedChainId && (!expectedGenesis || item.identity.genesisHash?.toLowerCase()===expectedGenesis)));
  return selectIndexingQuorum(eligible,Math.max(2,Number(config.indexQuorumPeers)||2));
}

async function indexBlock(url, height) {
  const block = (await rpc(url,'eth_getBlockByNumber',[`0x${height.toString(16)}`,true],10000)).result;
  if (!block) throw new Error(`block ${height} not found`);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing=await client.query('SELECT hash FROM blocks WHERE height=$1',[height]);
    if (existing.rows[0] && existing.rows[0].hash !== block.hash) throw new Error(`확정성 위반 감지: 높이 ${height}의 기존 해시와 RPC 해시가 다릅니다.`);
    if (height>0) {
      const parent=await client.query('SELECT hash FROM blocks WHERE height=$1',[height-1]);
      if (parent.rows[0] && parent.rows[0].hash !== block.parentHash) throw new Error(`부모 블록 불일치: 높이 ${height}`);
    }
    await client.query(`INSERT INTO blocks(height,hash,parent_hash,producer,timestamp,tx_count,size_bytes,raw)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(height) DO UPDATE SET hash=EXCLUDED.hash,parent_hash=EXCLUDED.parent_hash,
      producer=EXCLUDED.producer,timestamp=EXCLUDED.timestamp,tx_count=EXCLUDED.tx_count,size_bytes=EXCLUDED.size_bytes,raw=EXCLUDED.raw,indexed_at=now()`,
      [height,block.hash,block.parentHash,block.miner,toNumber(block.timestamp),block.transactions.length,toNumber(block.size||'0x0'),block]);
    for (const [i,tx] of block.transactions.entries()) {
      const receipt=(await rpc(url,'eth_getTransactionReceipt',[tx.hash],10000)).result;
      if (!receipt) throw new Error(`transaction receipt ${tx.hash} not found`);
      const fee=actualTransactionFee(tx,receipt),recipient=transactionRecipient(tx,receipt);
      await client.query(`INSERT INTO transactions(hash,block_height,tx_index,sender,recipient,value,fee,nonce,raw)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(hash) DO NOTHING`,
        [tx.hash,height,i,tx.from,recipient,hexToBigInt(tx.value||'0x0').toString(),fee.toString(),toNumber(tx.nonce||'0x0'),{...tx,receipt}]);
      await indexReceiptLogs(client,(method,params)=>rpc(url,method,params,10000).then(r=>r.result),receipt,height);
      for (const address of [tx.from,recipient]) await client.query(`INSERT INTO address_balances(address,balance,tx_count,first_seen_height,last_seen_height)
        VALUES($1,0,1,$2,$2) ON CONFLICT(address) DO UPDATE SET tx_count=address_balances.tx_count+1,last_seen_height=$2`,[address,height]);
    }
    await client.query(`INSERT INTO explorer_state(key,value) VALUES('last_height',$1) ON CONFLICT(key) DO UPDATE SET value=$1,updated_at=now()`,[String(height)]);
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function refreshBalances(url) {
  let offset=0; const limit=1000, changed=[];
  while (true) {
    const page=(await rpc(url,'ieum_addressBalances',[offset,limit],15000)).result;
    changed.push(...diffBalances(balanceCache,page.accounts||[]));
    offset += (page.accounts||[]).length;
    if (!page.accounts?.length || offset>=Number(page.total)) break;
  }
  // 바뀐 주소만 1000건 단위로 묶어서 한 번에 기록합니다.
  for (let i=0;i<changed.length;i+=1000) {
    const chunk=changed.slice(i,i+1000);
    await query(`INSERT INTO address_balances(address,balance,locked,updated_at)
      SELECT a,b::numeric,l,now() FROM unnest($1::text[],$2::text[],$3::boolean[]) AS t(a,b,l)
      ON CONFLICT(address) DO UPDATE SET balance=EXCLUDED.balance,locked=EXCLUDED.locked,updated_at=now()`,
      [chunk.map(x=>x.address),chunk.map(x=>x.balance),chunk.map(x=>x.locked)]);
  }
  return changed.length;
}

async function repairLegacyTransactionFees(url) {
  const rows=await query("SELECT hash,raw FROM transactions WHERE NOT (raw ? 'receipt') ORDER BY block_height,tx_index LIMIT 200");
  for(const row of rows.rows){
    const receipt=(await rpc(url,'eth_getTransactionReceipt',[row.hash],10000)).result;
    if(!receipt)continue;
    const fee=actualTransactionFee(row.raw,receipt);
    await query('UPDATE transactions SET fee=$2,raw=$3 WHERE hash=$1',[row.hash,fee.toString(),{...row.raw,receipt}]);
  }
}

// 1.0.0.93 이전에 색인한 블록의 영수증 로그에서 토큰·NFT 전송을 한 번 채웁니다.
let tokenBackfillDone=false;
async function backfillTokens(url){
  if(tokenBackfillDone)return;
  await query(await readFile(join(root,'db/migrate-1.0.0.93.sql'),'utf8'));
  const flag=await query("SELECT 1 FROM explorer_state WHERE key='tokens_v1'");
  if(!flag.rows.length){
    const call=(method,params)=>rpc(url,method,params,10000).then(r=>r.result);let n=0;
    const rows=await query("SELECT block_height,raw->'receipt' receipt FROM transactions WHERE jsonb_array_length(coalesce(raw->'receipt'->'logs','[]'::jsonb))>0 ORDER BY block_height,tx_index");
    for(const row of rows.rows)n+=await indexReceiptLogs({query:(sql,params)=>query(sql,params)},call,row.receipt,Number(row.block_height));
    await query("INSERT INTO explorer_state(key,value) VALUES('tokens_v1',$1) ON CONFLICT(key) DO UPDATE SET value=$1,updated_at=now()",[String(n)]);
    console.log(new Date().toISOString(),`토큰·NFT 전송 ${n}건을 지난 블록에서 채웠습니다.`);
  }
  tokenBackfillDone=true;
}

async function ensureChainIdentity(url, tip) {
  const genesis=(await rpc(url,'eth_getBlockByNumber',['0x0',false],10000)).result;
  if (!genesis?.hash) throw new Error('genesis block 0 not found');
  const state=await query("SELECT key,value FROM explorer_state WHERE key IN ('genesis_hash','last_height')");
  const values=new Map(state.rows.map(row=>[row.key,row.value]));
  const previousGenesis=values.get('genesis_hash');
  const previousHeight=Number(values.get('last_height') ?? -1);
  if ((previousGenesis && previousGenesis !== genesis.hash) || previousHeight > tip) {
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM token_transfers');
      await client.query('DELETE FROM blocks');
      await client.query('DELETE FROM address_balances');
      await client.query("DELETE FROM explorer_state WHERE key IN ('last_height','tokens_v1')");
      await client.query('COMMIT');
      console.warn(new Date().toISOString(),'chain reset detected; explorer index cleared');
      balanceCache.clear();
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
  await query(`INSERT INTO explorer_state(key,value) VALUES('genesis_hash',$1)
    ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,[genesis.hash]);
}

async function cycle() {
  const quorum=await indexingQuorum(); const url=quorum[0].node.rpcUrl; const tip=quorum[0].finalized.height-confirmations;
  const now=Date.now();
  if (isDue(lastNodesAt,now,NODE_STATUS_MS)) { lastNodesAt=now; await refreshNodes(); }
  if (!shouldRefreshBalances({tip,lastTip,lastRefreshAt:lastBalanceAt,now})) return;
  await ensureChainIdentity(url,tip);
  await backfillTokens(url);
  const state=await query("SELECT value FROM explorer_state WHERE key='last_height'");
  let next=state.rows.length?Number(state.rows[0].value)+1:0;
  const hadNewBlocks=next<=tip;
  while (next<=tip && !stopping) { await indexBlock(url,next++); }
  if (hadNewBlocks || lastTip===null) await repairLegacyTransactionFees(url);
  await refreshBalances(url);
  lastTip=tip; lastBalanceAt=now;
}

async function refreshNodes() {
  await query('UPDATE discovered_nodes SET online=false WHERE source_node_id IS NOT NULL');
  for (const node of config.nodes) {
    try {
      const status=(await rpc(node.rpcUrl,'ieum_nodeStatus')).result;
      await query(`INSERT INTO discovered_nodes(node_id,name,rpc_url,version,height,peer_count,online,raw,last_seen_at)
        VALUES($1,$2,$3,$4,$5,$6,true,$7,now()) ON CONFLICT(node_id) DO UPDATE SET name=EXCLUDED.name,rpc_url=EXCLUDED.rpc_url,
        version=EXCLUDED.version,height=EXCLUDED.height,peer_count=EXCLUDED.peer_count,online=true,raw=EXCLUDED.raw,last_seen_at=now()`,
        [node.id,node.name,node.rpcUrl,status.version,status.height,status.peers,status]);
      try {
        const peerInfo=(await rpc(node.rpcUrl,'ieum_peerInfo')).result;
        for (const peer of peerInfo.peers||[]) await query(`INSERT INTO discovered_nodes(node_id,name,p2p_address,version,height,peer_count,online,source_node_id,raw,last_seen_at)
          VALUES($1,$2,$3,$4,$5,$6,true,$7,$8,now()) ON CONFLICT(node_id) DO UPDATE SET p2p_address=EXCLUDED.p2p_address,version=EXCLUDED.version,
          height=EXCLUDED.height,peer_count=EXCLUDED.peer_count,online=true,source_node_id=EXCLUDED.source_node_id,raw=EXCLUDED.raw,last_seen_at=now()`,
          [peer.peerId,peer.peerId,peer.address,null,peerInfo.height,peer.connections,node.id,peer]);
      } catch {}
    } catch { await query('UPDATE discovered_nodes SET online=false WHERE node_id=$1',[node.id]); }
  }
}

process.on('SIGTERM',()=>{stopping=true}); process.on('SIGINT',()=>{stopping=true});
while (!stopping) { try { await cycle(); } catch (error) { console.error(new Date().toISOString(),error.message); }
  await new Promise(resolve=>setTimeout(resolve,interval)); }
await pool.end();
