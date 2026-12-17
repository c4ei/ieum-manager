// 양자 위험 주소 확인(1.0.0.62): 비트코인·이더리움 주소의 공개키가 이미 체인에 드러났는지와 잔액으로 위험도를 매깁니다.
// 주소는 저장하지 않고(로그·DB 없음) 짧게 메모리에만 캐시합니다. 결과는 언어와 상관없는 코드로 돌려주고 화면이 글로 바꿉니다.
import {createHash} from 'node:crypto';
import {getAddress} from 'ethers';

const sha=b=>createHash('sha256').update(b).digest();
const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58check(text){
  let n=0n;for(const c of text){const i=B58.indexOf(c);if(i<0)return null;n=n*58n+BigInt(i);}
  let hex=n.toString(16);if(hex.length%2)hex='0'+hex;
  const raw=Buffer.concat([Buffer.alloc(text.match(/^1*/)[0].length),Buffer.from(hex,'hex')]);
  if(raw.length<5)return null;const body=raw.subarray(0,-4);
  return sha(sha(body)).subarray(0,4).equals(raw.subarray(-4))?body:null;
}
const CHARSET='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function polymod(values){const G=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];let chk=1;for(const v of values){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^v;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=G[i];}return chk>>>0;}
function bech32Decode(text){
  const s=text.toLowerCase();if(s!==text&&text.toUpperCase()!==text)return null;
  const pos=s.lastIndexOf('1');if(pos<1||pos+7>s.length||s.length>90)return null;
  const hrp=s.slice(0,pos),data=[...s.slice(pos+1)].map(c=>CHARSET.indexOf(c));if(data.some(d=>d<0))return null;
  const check=polymod([...[...hrp].map(c=>c.charCodeAt(0)>>5),0,...[...hrp].map(c=>c.charCodeAt(0)&31),...data]);
  const variant=check===1?'bech32':check===0x2bc830a3?'bech32m':null;if(!variant)return null;
  const words=data.slice(0,-6),version=words[0];let acc=0,bits=0;const prog=[];
  for(const w of words.slice(1)){acc=(acc<<5)|w;bits+=5;while(bits>=8){bits-=8;prog.push((acc>>bits)&255);}}
  if(bits>=5||((acc<<(8-bits))&255&((1<<bits)-1)))return null;
  return {hrp,version,program:Buffer.from(prog),variant};
}

// 주소 형식만으로 체인·종류를 판별합니다. 공개키 노출 규칙: 보낸 적이 있으면 서명에 공개키가 드러납니다(Taproot는 주소 자체가 공개키).
export function classify(input){
  const a=String(input||'').trim();
  if(/^0x[0-9a-fA-F]{40}$/.test(a)){try{return {chain:'eth',address:getAddress(a),type:'eoa'};}catch{return null;}}
  if(/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)){const body=base58check(a);if(!body||body.length!==21)return null;
    if(body[0]===0x00)return {chain:'btc',address:a,type:'p2pkh'};if(body[0]===0x05)return {chain:'btc',address:a,type:'p2sh'};return null;}
  if(/^bc1/i.test(a)){const d=bech32Decode(a);if(!d||d.hrp!=='bc')return null;const addr=a.toLowerCase();
    if(d.version===0&&d.variant==='bech32'&&d.program.length===20)return {chain:'btc',address:addr,type:'p2wpkh'};
    if(d.version===0&&d.variant==='bech32'&&d.program.length===32)return {chain:'btc',address:addr,type:'p2wsh'};
    if(d.version===1&&d.variant==='bech32m'&&d.program.length===32)return {chain:'btc',address:addr,type:'p2tr'};
    return null;}
  return null;
}

// 위험도: high(공개키 노출 + 잔액), medium(노출됐지만 잔액 없음 → 다시 받으면 위험), low(잔액 있으나 아직 노출 안 됨), none(쓴 적 없음), unknown(계약 지갑 등)
export function riskOf({exposed,hasBalance,contract=false}){
  if(contract)return 'unknown';
  if(exposed&&hasBalance)return 'high';
  if(exposed)return 'medium';
  return hasBalance?'low':'none';
}

const SATS=100_000_000n,WEI=10n**18n;
const fmt=(v,unit,dec)=>{const s=(BigInt(v)*10n**BigInt(dec)/unit).toString().padStart(dec+1,'0');return `${s.slice(0,-dec)}.${s.slice(-dec)}`.replace(/\.?0+$/,'');};

async function getJson(fetchFn,url){const r=await fetchFn(url,{headers:{accept:'application/json'},signal:AbortSignal.timeout(12000)});if(r.status===400)return {invalid:true};if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();}
// 비트코인: Esplora API(mempool.space, 실패하면 blockstream.info). 확정+대기 중 거래를 함께 봅니다.
export async function checkBtc(info,{fetchFn=fetch,apis=['https://mempool.space/api','https://blockstream.info/api']}={}){
  let data,last;for(const base of apis){try{data=await getJson(fetchFn,`${base}/address/${info.address}`);break;}catch(error){last=error;}}
  if(!data)throw last||new Error('비트코인 조회에 실패했습니다.');
  if(data.invalid)throw Object.assign(new Error('주소를 확인할 수 없습니다.'),{status:400});
  const c=data.chain_stats||{},m=data.mempool_stats||{};
  const funded=BigInt(c.funded_txo_sum||0)+BigInt(m.funded_txo_sum||0),spent=BigInt(c.spent_txo_sum||0)+BigInt(m.spent_txo_sum||0);
  const spends=Number(c.spent_txo_count||0)+Number(m.spent_txo_count||0),receives=Number(c.funded_txo_count||0)+Number(m.funded_txo_count||0);
  const balance=funded-spent,hasBalance=balance>0n;
  const reasons=[];let exposed;
  if(info.type==='p2tr'){exposed=receives>0;reasons.push('taproot-key');}
  else{exposed=spends>0;reasons.push(exposed?'spent-reveals-key':receives?'received-only':'unused');}
  if(receives>1)reasons.push('reused');
  return {...info,exposed,risk:riskOf({exposed,hasBalance}),reasons,balance:fmt(balance,SATS,8),unit:'BTC',received:receives,spent:spends,txCount:Number(c.tx_count||0)+Number(m.tx_count||0)};
}

async function rpc(fetchFn,urls,method,params){
  let last;for(const url of urls){try{const r=await fetchFn(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(12000)});
    const j=await r.json();if(j.error)throw new Error(j.error.message);return j.result;}catch(error){last=error;}}
  throw last||new Error('이더리움 조회에 실패했습니다.');
}
// 이더리움: 계정(EOA)은 거래를 한 번이라도 보내면(nonce>0) 서명에서 공개키가 드러납니다. 코드가 있으면 계약 지갑(EIP-7702 위임은 EOA로 봄).
export async function checkEth(info,{fetchFn=fetch,rpcs=['https://eth.drpc.org','https://1rpc.io/eth']}={}){
  const [nonceHex,balHex,code]=await Promise.all([rpc(fetchFn,rpcs,'eth_getTransactionCount',[info.address,'latest']),rpc(fetchFn,rpcs,'eth_getBalance',[info.address,'latest']),rpc(fetchFn,rpcs,'eth_getCode',[info.address,'latest'])]);
  const nonce=Number(BigInt(nonceHex)),balance=BigInt(balHex),hasCode=code&&code!=='0x';
  const delegated=hasCode&&/^0xef0100/i.test(code),contract=hasCode&&!delegated;
  const exposed=!contract&&nonce>0,reasons=[];
  if(contract)reasons.push('contract');else{reasons.push(exposed?'sent-reveals-key':balance>0n?'received-only':'unused');if(delegated)reasons.push('delegated');}
  return {...info,type:contract?'contract':'eoa',exposed:contract?null:exposed,risk:riskOf({exposed,hasBalance:balance>0n,contract}),reasons,balance:fmt(balance,WEI,6),unit:'ETH',sent:nonce};
}

export function quantumConfig(env=process.env){
  const list=v=>String(v||'').split(',').map(x=>x.trim()).filter(Boolean);
  return {btcApis:list(env.IEUM_QUANTUM_BTC_API).length?list(env.IEUM_QUANTUM_BTC_API):['https://mempool.space/api','https://blockstream.info/api'],
    ethRpcs:list(env.IEUM_QUANTUM_ETH_RPC).length?list(env.IEUM_QUANTUM_ETH_RPC):['https://eth.drpc.org','https://1rpc.io/eth']};
}
export async function checkAddress(input,{fetchFn=fetch,cfg=quantumConfig()}={}){
  const info=classify(input);if(!info)throw Object.assign(new Error('비트코인(1·3·bc1) 또는 이더리움(0x) 주소를 넣어 주세요.'),{status:400});
  return info.chain==='btc'?checkBtc(info,{fetchFn,apis:cfg.btcApis}):checkEth(info,{fetchFn,rpcs:cfg.ethRpcs});
}

// 공유 링크(?r=high 등)로 들어오면 SNS 미리보기 제목·설명을 위험도에 맞게 바꿉니다. 주소는 링크에 넣지 않습니다.
export const SHARE_RISKS=['high','medium','low','none'];
const SHARE={
  ko:{title:{high:'내 코인 주소의 양자 위험: 높음',medium:'내 코인 주소의 양자 위험: 보통',low:'내 코인 주소의 양자 위험: 낮음',none:'내 코인 주소의 양자 위험: 걸린 돈 없음'},desc:'비트코인·이더리움 주소의 공개키가 이미 드러났는지 무료로 확인해 보세요. 주소는 저장하지 않아요.'},
  ja:{title:{high:'私の暗号資産アドレスの量子リスク: 高い',medium:'私の暗号資産アドレスの量子リスク: 中程度',low:'私の暗号資産アドレスの量子リスク: 低い',none:'私の暗号資産アドレスの量子リスク: 危険な資金なし'},desc:'ビットコイン・イーサリアムのアドレスの公開鍵がすでに露出しているか無料でチェック。アドレスは保存しません。'},
  zh:{title:{high:'我的加密地址量子风险: 高',medium:'我的加密地址量子风险: 中',low:'我的加密地址量子风险: 低',none:'我的加密地址量子风险: 无风险资金'},desc:'免费检查你的比特币、以太坊地址的公钥是否已经暴露。我们不保存地址。'},
  en:{title:{high:'My crypto address quantum risk: HIGH',medium:'My crypto address quantum risk: MEDIUM',low:'My crypto address quantum risk: LOW',none:'My crypto address quantum risk: no funds at risk'},desc:'Check for free whether your Bitcoin or Ethereum address has an exposed public key. Addresses are never stored.'},
};
const attr=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
export function shareMeta(html,lang,risk){
  const t=SHARE[lang];if(!t||!SHARE_RISKS.includes(risk))return html;
  // 미리보기 이미지도 위험도 카드로 바꾼다(/og/quantum-<위험도>-<언어>.png, 1.0.0.76).
  return html.replace(/(<meta property="og:title" content=")[^"]*(")/,`$1${attr(t.title[risk])}$2`).replace(/(<meta property="og:description" content=")[^"]*(")/,`$1${attr(t.desc)}$2`)
    .replace(/(<meta property="og:image" content="[^"]*\/)og-quantum\.png(")/,`$1og/quantum-${risk}-${lang}.png$2`);
}
