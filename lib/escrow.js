// 안전거래(IeumEscrow 계약) 조회와 거래 데이터 만들기. 읽기는 eth_call이라 블록·거래를 만들지 않습니다.
import {readFileSync} from 'node:fs';
import {Interface,formatEther,getAddress,isAddress,parseEther} from 'ethers';
import {rpc} from './rpc.js';

const artifact=JSON.parse(readFileSync(new URL('../contracts/IeumEscrow.json',import.meta.url),'utf8'));
export const escrowInterface=new Interface(artifact.abi);
export const STATES=['none','funded','disputed','released','refunded','resolved'];
export const STATE_LABELS={funded:'대금 보관 중',disputed:'분쟁 중',released:'구매확정',refunded:'환불됨',resolved:'중재 완료'};
export const DURATION_DAYS=[3,7,14,30];
const ZERO='0x0000000000000000000000000000000000000000';
const LIST_LIMIT=50,MAX_TITLE=80,DAY=86400;

const envAddress=name=>{const value=String(process.env[name]||'').trim();return isAddress(value)?getAddress(value):'';};
export const escrowContract=()=>envAddress('IEUM_ESCROW_CONTRACT');
// 기본 중재자(운영팀이 웹 지갑 등으로 직접 판정하는 지갑). 없으면 화면에서 "운영팀 중재"를 숨깁니다.
export const defaultArbiter=()=>envAddress('IEUM_ESCROW_ARBITER');

async function call(url,contract,fn,args){
  const data=escrowInterface.encodeFunctionData(fn,args);
  const {result}=await rpc(url,'eth_call',[{to:contract,data},'latest'],5000);
  const decoded=escrowInterface.decodeFunctionResult(fn,result);return decoded.length===1?decoded[0]:decoded;
}
const iso=sec=>Number(sec)?new Date(Number(sec)*1000).toISOString():null;

export function shapeDeal(id,d,now=Date.now()/1000){
  const state=STATES[Number(d.state)]||'none',deadline=Number(d.deadline);
  return {id:Number(id),state,stateLabel:STATE_LABELS[state]||state,
    buyer:getAddress(d.buyer),seller:getAddress(d.seller),arbiter:d.arbiter===ZERO?null:getAddress(d.arbiter),
    amount:formatEther(d.amount),amountWei:d.amount.toString(),
    toSeller:state==='funded'||state==='disputed'?null:formatEther(d.toSeller),
    toBuyer:state==='funded'||state==='disputed'?null:formatEther(d.amount-d.toSeller),
    title:d.title,created:iso(d.created),deadline:iso(deadline),closed:iso(d.closed),
    claimable:state==='funded'&&deadline<=now,open:state==='funded'||state==='disputed'};
}

// 없는 번호는 계약이 NotFound로 되돌리므로 null을 돌려줍니다.
export async function getDeal(url,contract,id){
  const n=Number(id);if(!Number.isSafeInteger(n)||n<1)return null;
  try{return shapeDeal(n,await call(url,contract,'get',[n]));}
  catch(error){if(/revert|NotFound|execution/i.test(error.message))return null;throw error;}
}
export async function dealsOf(url,contract,address){
  const [ids,items,total]=await call(url,contract,'dealsOf',[getAddress(address),0,LIST_LIMIT]);
  return {total:Number(total),items:items.map((d,i)=>shapeDeal(ids[i],d))};
}
export async function pendingOf(url,contract,address){return formatEther(await call(url,contract,'pending',[getAddress(address)]));}

const tx=(contract,fn,args,value=0n)=>({to:contract,data:escrowInterface.encodeFunctionData(fn,args),value:'0x'+value.toString(16)});
function dealId(value){const n=Number(value);if(!Number.isSafeInteger(n)||n<1)throw new Error('거래 번호가 올바르지 않습니다.');return n;}
function amountWei(value){
  const text=String(value||'').trim();
  if(!/^\d+(\.\d{1,18})?$/.test(text))throw new Error('금액이 올바르지 않습니다. 숫자로 입력해 주세요.');
  const wei=parseEther(text);if(wei<=0n)throw new Error('금액이 올바르지 않습니다. 0보다 커야 해요.');return wei;
}

// seller·arbiter 는 서버에서 이름(.ieum)을 주소로 바꾼 뒤 넘깁니다.
export function buildEscrowTx(contract,action,{id,seller,arbiter,from,days,title,amount,toSeller,more}={}){
  if(action==='create'){
    if(!isAddress(seller||''))throw new Error('판매자 지갑 주소가 올바르지 않습니다.');
    if(arbiter&&!isAddress(arbiter))throw new Error('중재자 지갑 주소가 올바르지 않습니다.');
    const s=getAddress(seller),a=arbiter?getAddress(arbiter):ZERO,f=from&&isAddress(from)?getAddress(from):'';
    if(f&&s===f)throw new Error('판매자 주소가 내 지갑과 같아요. 상대방 주소를 넣어 주세요.');
    if(a!==ZERO&&(a===s||a===f))throw new Error('중재자는 구매자·판매자가 아닌 다른 지갑이어야 해요.');
    if(!DURATION_DAYS.includes(Number(days)))throw new Error(`구매확정 기한은 ${DURATION_DAYS.join('·')}일 중에서 골라 주세요.`);
    const t=String(title||'').trim();if(!t)throw new Error('무엇을 거래하는지 짧게 적어 주세요.');
    if(Buffer.byteLength(t)>MAX_TITLE)throw new Error('거래 제목이 너무 길어요. (한글 약 26자까지)');
    return tx(contract,'create',[s,a,Number(days)*DAY,t],amountWei(amount));
  }
  if(['release','refund','claim','dispute'].includes(action))return tx(contract,action,[dealId(id)]);
  if(action==='resolve'){const n=dealId(id),text=String(toSeller??'').trim();
    if(!/^\d+(\.\d{1,18})?$/.test(text))throw new Error('판매자에게 줄 금액이 올바르지 않습니다.');return tx(contract,'resolve',[n,parseEther(text)]);}
  if(action==='extend'){if(!DURATION_DAYS.includes(Number(more)))throw new Error(`늘릴 기간은 ${DURATION_DAYS.join('·')}일 중에서 골라 주세요.`);return tx(contract,'extend',[dealId(id),Number(more)*DAY]);}
  if(action==='withdraw')return tx(contract,'withdraw',[]);
  throw new Error('지원하지 않는 작업입니다.');
}
