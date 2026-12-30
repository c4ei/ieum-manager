// 지급 지갑의 양자내성(ieum1, ML-DSA-44) 서명. ieum-wallet src/pq.ts·Core src/pq.rs와 같은 규칙입니다.
// 체인 v10(높이 10)부터 0x 서명은 ieum1으로 옮기는 송금만, v12(높이 100)부터 0x EVM도 받지 않으므로 지급은 ieum1으로 합니다.
import {ml_dsa44} from '@noble/post-quantum/ml-dsa.js';
import {sha256} from '@noble/hashes/sha2.js';
import {sha3_256} from '@noble/hashes/sha3.js';
import {SigningKey,getBytes,hexlify,keccak256} from 'ethers';

const enc=new TextEncoder();
const HRP='ieum',CONTEXT=enc.encode('ieum-v1'),ADDRESS_DOMAIN=enc.encode('IEUM-PQ-ADDR-V1'),ACTION_DOMAIN=enc.encode('IEUM-TX-ACTION-V1'),EVM_ALIAS_DOMAIN=enc.encode('IEUM-PQ-EVM-V1');
export const STAKING_SYSTEM_ADDRESS='0x0000000000000000000000000000000000021004';
export const PQ_ADDRESS=/^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$/;
export const LEGACY_ADDRESS=/^0x[0-9a-f]{40}$/i;
export const isPayoutRecipient=value=>LEGACY_ADDRESS.test(String(value||''))||isPqAddress(String(value||''));
// 받는 주소를 원장 표기로: 0x는 소문자, ieum1은 그대로(bech32m은 소문자만 씀).
export const normalizeRecipient=value=>String(value||'').trim().toLowerCase();

// 수수료(Core fee_market.rs, 지갑 feeQuote.ts와 같은 식). 노드 요금이 올라도 거절되지 않게 50%를 더 냅니다.
const BASE_BYTES=200n,FLOOR_FEE_PER_BYTE=1_000_000_000n,LEGACY_MIN_FEE=21_000n,BPS=10_000n;
export const ML_DSA44_SIGNATURE_HEX=2n*(1312n+2420n);
export const LEGACY_SIGNATURE_HEX=2n*(65n+32n+32n);
export function quoteFee(quote,signatureHex,actionBytes=0n){
  const rate=BigInt(quote?.baseFeePerByte??FLOOR_FEE_PER_BYTE),perByte=rate>FLOOR_FEE_PER_BYTE?rate:FLOOR_FEE_PER_BYTE;
  const discount=BigInt(Math.min(Math.max(Number(quote?.discountBps)||0,0),10_000));
  const full=(BASE_BYTES+signatureHex+actionBytes)*perByte*(BPS-discount),min=(full+BPS-1n)/BPS,fee=(min*3n+1n)/2n;
  return fee>LEGACY_MIN_FEE?fee:LEGACY_MIN_FEE;
}
export async function fetchFeeQuote(rpcCall,address){
  try{const result=await rpcCall('ieum_feeQuote',[{address}]);return {baseFeePerByte:result?.baseFeePerByte??FLOOR_FEE_PER_BYTE.toString(),discountBps:result?.discountBps??0};}
  catch{return {baseFeePerByte:FLOOR_FEE_PER_BYTE.toString(),discountBps:0};}
}

export function pqAccountFromSeed(seedHex){
  const hex=String(seedHex||'').trim().replace(/^0x/,'');
  if(!/^[0-9a-f]{64}$/i.test(hex))throw new Error('IEUM_PAYOUT_PQ_SEED는 64자리 hex(32바이트)여야 합니다.');
  const {publicKey,secretKey}=ml_dsa44.keygen(getBytes(`0x${hex}`));
  return {address:pqAddress(publicKey),publicKey,secretKey};
}
export function pqAddress(publicKey){
  if(publicKey.length!==1312)throw new Error('ML-DSA-44 공개키 길이가 잘못되었습니다.');
  return bech32mEncode(HRP,concat(Uint8Array.of(1),sha3_256(concat(ADDRESS_DOMAIN,Uint8Array.of(1),publicKey))));
}
export function isPqAddress(value){
  if(!PQ_ADDRESS.test(value))return false;
  try{const {hrp,payload}=bech32mDecode(value);return hrp===HRP&&payload.length===33&&(payload[0]===1||payload[0]===2);}catch{return false;}
}

// Core Transaction::signing_bytes: text(from)‖text(to)‖u128(amount)‖u128(fee)‖u64(nonce)[‖"IEUM-TX-ACTION-V1"‖action]
function actionBytes(action){
  if(!action||action.type==='transfer')return new Uint8Array();
  if(action.type==='grant_accrual')return concat(ACTION_DOMAIN,Uint8Array.of(5),text(action.recipient));
  if(action.type==='pq_evm')return concat(ACTION_DOMAIN,Uint8Array.of(10),text(action.data),u64(BigInt(action.gas_limit)),u64(BigInt(action.gas_price)));
  throw new Error(`지원하지 않는 지급 거래 종류: ${action.type}`);
}
export const signingBytes=tx=>concat(text(tx.from),text(tx.to),u128(BigInt(tx.amount)),u128(BigInt(tx.fee)),u64(BigInt(tx.nonce)),actionBytes(tx.action));
export const nativeTransactionId=tx=>`0x${hexlify(sha256(concat(signingBytes(tx),enc.encode(tx.signature)))).slice(2)}`;

function unsigned({from,to,amount,fee,nonce,action}){
  if(BigInt(nonce)>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('nonce가 너무 큽니다.');
  const tx={from,to,amount:BigInt(amount).toString(),fee:BigInt(fee).toString(),nonce:Number(nonce)};
  if(action&&action.type!=='transfer')tx.action=action;
  return tx;
}
// ieum1 계정의 일반 송금 또는 잠긴 적립(GrantAccrual). raw는 ieum_sendSignedTransaction에 그대로 넣는 JSON 문자열입니다.
export function signPqPayout(account,{to,value,nonce,fee,action}){
  // 0x 받는 주소는 반드시 소문자로: 체인 일반 송금은 대소문자를 그대로 잔액 키로 써서, 체크섬(대소문자 섞인) 주소로 보내면 아무도 못 쓰는 잔액이 됩니다(1.0.0.90).
  if(LEGACY_ADDRESS.test(String(to||'')))to=String(to).toLowerCase();
  const tx=unsigned({from:account.address,to,amount:value,fee,nonce,action});
  const signature=ml_dsa44.sign(signingBytes(tx),account.secretKey,{context:CONTEXT});
  const signed={...tx,signature:hexlify(concat(account.publicKey,signature)).slice(2)};
  return {raw:JSON.stringify(signed),expectedHash:nativeTransactionId(signed),nonce:signed.nonce,from:signed.from,to:signed.to,value:BigInt(signed.amount)};
}
// 옛 0x 지급 지갑 잔액을 ieum1으로 옮기는 IEUM 네이티브 secp256k1 송금(공개키 65 ‖ r ‖ s). v10 이후에도 허용되는 유일한 0x 송금입니다.
export function signLegacyToPq(privateKey,{from,to,value,nonce,fee}){
  if(!isPqAddress(to))throw new Error('옛 0x 지갑은 ieum1 주소로만 보낼 수 있습니다.');
  // .env 값은 0x 없이 저장돼 있을 수 있다(ethers Wallet은 받지만 SigningKey는 거절하고 오류에 키를 그대로 찍는다).
  const hex=String(privateKey||'').trim().replace(/^0x/i,'');
  if(!/^[0-9a-f]{64}$/i.test(hex))throw new Error('옛 0x 지급 지갑 개인키 형식이 올바르지 않습니다.');
  const key=new SigningKey(`0x${hex}`),tx=unsigned({from:String(from).toLowerCase(),to,amount:value,fee,nonce});
  const sig=key.sign(sha256(signingBytes(tx)));
  const signed={...tx,signature:hexlify(concat(getBytes(key.publicKey),getBytes(sig.r),getBytes(sig.s))).slice(2)};
  return {raw:JSON.stringify(signed),expectedHash:nativeTransactionId(signed),nonce:signed.nonce};
}
// ieum1 계정이 계약을 부를 때 쓰는 0x 주소(msg.sender). Core pq_evm_address와 같은 식입니다.
// 노드 보상 주소 연결(Core reward_link.rs): "ieum-node-reward-registration-v1:{주소}:{PeerId}"에 ieum1 키로 서명.
// Core verify_pq와 같은 형식(공개키 1312바이트‖서명 2420바이트의 hex, 컨텍스트 "ieum-v1")입니다.
export const nodeRewardMessage=(rewardAddress,peerId)=>`ieum-node-reward-registration-v1:${rewardAddress}:${peerId}`;
export function signOwnerMessage(account,message){
  const bytes=typeof message==='string'?enc.encode(message):message;
  const signature=ml_dsa44.sign(bytes,account.secretKey,{context:CONTEXT});
  return hexlify(concat(account.publicKey,signature)).slice(2);
}
export function nodeRewardLink(account,peerId){
  const id=String(peerId||'').trim();
  if(!/^12D3KooW[1-9A-HJ-NP-Za-km-z]{44,48}$/.test(id))throw new Error('PeerId 형식이 아닙니다(12D3KooW로 시작).');
  return {rewardAddress:account.address,peerId:id,rewardSignatureHex:signOwnerMessage(account,nodeRewardMessage(account.address,id))};
}
export function pqEvmAlias(address){
  if(!isPqAddress(address))throw new Error('ieum1 주소가 아닙니다.');
  const {payload}=bech32mDecode(address);
  return `0x${keccak256(concat(EVM_ALIAS_DOMAIN,payload)).slice(-40)}`;
}
// ieum1 계정의 계약 배포(to='')·호출(PqEvm, 체인 v11). fee는 gasLimit × gasPrice이고 쓰고 남은 가스는 돌려받습니다.
export function signPqEvm(account,{to='',value=0n,nonce,data='0x',gasLimit,gasPrice}){
  const hex=String(data||'0x').replace(/^0x/i,'').toLowerCase();
  if(!/^([0-9a-f]{2})*$/.test(hex))throw new Error('calldata가 올바른 hex가 아닙니다.');
  const target=String(to||'').toLowerCase();
  if(target&&!LEGACY_ADDRESS.test(target))throw new Error('계약 주소는 0x 주소여야 합니다.');
  const action={type:'pq_evm',data:hex,gas_limit:Number(gasLimit),gas_price:Number(gasPrice)};
  if(!Number.isSafeInteger(action.gas_limit)||!Number.isSafeInteger(action.gas_price)||action.gas_limit<=0||action.gas_price<=0)throw new Error('gasLimit·gasPrice가 올바르지 않습니다.');
  return signPqPayout(account,{to:target,value,nonce,fee:BigInt(gasLimit)*BigInt(gasPrice),action});
}
// 저장된 JSON raw를 읽어 다시 계산한 ID와 함께 돌려줍니다(복구·재전파 전 검사).
export function inspectNativePayout(raw){
  let tx;try{tx=JSON.parse(String(raw||''));}catch{throw new Error('저장된 서명 거래 JSON이 올바르지 않습니다.');}
  if(!tx||typeof tx.from!=='string'||typeof tx.to!=='string'||typeof tx.signature!=='string')throw new Error('저장된 서명 거래 형식이 올바르지 않습니다.');
  return {from:tx.from,to:tx.to,value:BigInt(tx.amount),fee:BigInt(tx.fee),nonce:Number(tx.nonce),action:tx.action||{type:'transfer'},raw:String(raw),expectedHash:nativeTransactionId(tx),tx};
}
export const isNativeRaw=raw=>String(raw||'').trimStart().startsWith('{');

function text(value){const bytes=enc.encode(value);return concat(u64(BigInt(bytes.length)),bytes);}
function u64(value){const out=new Uint8Array(8);new DataView(out.buffer).setBigUint64(0,value);return out;}
function u128(value){if(value<0n||value>=1n<<128n)throw new Error('금액 범위를 벗어났습니다.');return concat(u64(value>>64n),u64(value&0xffff_ffff_ffff_ffffn));}
function concat(...parts){const out=new Uint8Array(parts.reduce((sum,part)=>sum+part.length,0));let offset=0;for(const part of parts){out.set(part,offset);offset+=part.length;}return out;}

const CHARSET='qpzry9x8gf2tvdw0s3jn54khce6mua7l',BECH32M=0x2bc830a3;
function polymod(values){const gen=[0x3b6a57b2,0x26508e6d,0x1ea119fa,0x3d4233dd,0x2a1462b3];let chk=1;for(const value of values){const top=chk>>>25;chk=((chk&0x1ffffff)<<5)^value;for(let i=0;i<5;i++)if((top>>>i)&1)chk^=gen[i];}return chk>>>0;}
const hrpExpand=hrp=>{const codes=[...hrp].map(c=>c.charCodeAt(0));return [...codes.map(c=>c>>5),0,...codes.map(c=>c&31)];};
function convertBits(data,from,to,pad){let acc=0,bits=0;const out=[],max=(1<<to)-1;for(const value of data){acc=(acc<<from)|value;bits+=from;while(bits>=to){bits-=to;out.push((acc>>bits)&max);}}if(pad&&bits>0)out.push((acc<<(to-bits))&max);else if(!pad&&(bits>=from||((acc<<(to-bits))&max)))throw new Error('bech32m 패딩 오류');return out;}
function bech32mEncode(hrp,payload){const data=convertBits(payload,8,5,true),mod=polymod([...hrpExpand(hrp),...data,0,0,0,0,0,0])^BECH32M;return `${hrp}1${[...data,...Array.from({length:6},(_,i)=>(mod>>>(5*(5-i)))&31)].map(v=>CHARSET[v]).join('')}`;}
function bech32mDecode(value){const lower=value.toLowerCase();if(value!==lower)throw new Error('bech32m 대문자');const split=lower.lastIndexOf('1');const hrp=lower.slice(0,split),data=[...lower.slice(split+1)].map(c=>{const i=CHARSET.indexOf(c);if(i<0)throw new Error('bech32m 문자 오류');return i;});if(polymod([...hrpExpand(hrp),...data])!==BECH32M)throw new Error('bech32m 체크섬 오류');return {hrp,payload:Uint8Array.from(convertBits(data.slice(0,-6),5,8,false))};}
