// 증명 기록(IeumAttest 계약) 조회. 읽기는 eth_call이라 블록·거래를 만들지 않습니다.
import {readFileSync} from 'node:fs';
import {Interface,getAddress,id as keccakText,isAddress} from 'ethers';
import {rpc} from './rpc.js';

const artifact=JSON.parse(readFileSync(new URL('../contracts/IeumAttest.json',import.meta.url),'utf8'));
export const attestInterface=new Interface(artifact.abi);
export const FILE_SCHEMA=keccakText('ieum.file.v1');
export const HASH_PATTERN=/^0x[0-9a-f]{64}$/i;
const ZERO='0x0000000000000000000000000000000000000000';
const LIST_LIMIT=50;

export function attestContract(){const value=String(process.env.IEUM_ATTEST_CONTRACT||'').trim();return isAddress(value)?getAddress(value):'';}
export const schemaLabel=schema=>schema===FILE_SCHEMA?'파일 공증':'기타 증명';

async function call(url,contract,fn,args){
  const data=attestInterface.encodeFunctionData(fn,args);
  const {result}=await rpc(url,'eth_call',[{to:contract,data},'latest'],5000);
  const decoded=attestInterface.decodeFunctionResult(fn,result);return decoded.length===1?decoded[0]:decoded;
}
const iso=sec=>Number(sec)?new Date(Number(sec)*1000).toISOString():null;

// 없는 uid는 계약이 NotFound로 되돌리므로 null을 돌려줍니다.
export async function getAttestation(url,contract,uid,labels=new Map()){
  if(!HASH_PATTERN.test(uid||''))return null;
  let a;try{a=await call(url,contract,'get',[uid]);}catch(error){if(/revert|NotFound|execution/i.test(error.message))return null;throw error;}
  const attester=getAddress(a.attester);
  if(!labels.has(attester))labels.set(attester,await call(url,contract,'issuerLabel',[attester]));
  const now=Date.now()/1000,expires=Number(a.expires),revoked=Number(a.revokedAt)>0;
  return {uid:uid.toLowerCase(),schema:a.schema,kind:schemaLabel(a.schema),attester,issuer:labels.get(attester)||null,
    subject:a.subject===ZERO?null:getAddress(a.subject),dataHash:a.dataHash,
    time:iso(a.time),expires:iso(expires),revokedAt:iso(a.revokedAt),
    valid:!revoked&&(!expires||expires>now)};
}

async function list(url,contract,fn,key){
  const [uids,total]=await call(url,contract,fn,[key,0,LIST_LIMIT]);
  const labels=new Map(),items=[];
  for(const uid of uids){const item=await getAttestation(url,contract,uid,labels);if(item)items.push(item);}
  return {total:Number(total),items};
}
// 같은 파일 해시의 기록은 시간순이라 첫 항목이 "가장 먼저 공증한 기록"입니다.
export const attestationsByHash=(url,contract,hash)=>list(url,contract,'byHash',hash);
export const attestationsByAttester=(url,contract,address)=>list(url,contract,'byAttester',getAddress(address));

export function notarizeTx(contract,fileHash){
  if(!HASH_PATTERN.test(fileHash||''))throw new Error('파일 해시가 올바르지 않습니다.');
  return {to:contract,data:attestInterface.encodeFunctionData('notarize',[fileHash]),value:'0x0'};
}
export function revokeTx(contract,uid){
  if(!HASH_PATTERN.test(uid||''))throw new Error('증명 번호가 올바르지 않습니다.');
  return {to:contract,data:attestInterface.encodeFunctionData('revoke',[uid]),value:'0x0'};
}
