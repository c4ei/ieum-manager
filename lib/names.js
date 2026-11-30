// .ieum 이름 서비스(IeumNames 계약) 조회. 읽기는 eth_call이라 블록·거래를 만들지 않습니다.
import {readFileSync} from 'node:fs';
import {Interface,formatEther,getAddress,isAddress} from 'ethers';
import {rpc} from './rpc.js';

const artifact=JSON.parse(readFileSync(new URL('../contracts/IeumNames.json',import.meta.url),'utf8'));
export const namesInterface=new Interface(artifact.abi);
export const NAME_PATTERN=/^(?!-)[a-z0-9-]{3,32}(?<!-)$/;
const ZERO='0x0000000000000000000000000000000000000000';

// 사용자가 "HSPark.ieum"처럼 입력해도 계약 규칙(소문자, 접미사 없음)에 맞춥니다.
export function normalizeName(input){return String(input||'').trim().toLowerCase().replace(/\.ieum$/,'');}
export function namesContract(){const value=String(process.env.IEUM_NAMES_CONTRACT||'').trim();return isAddress(value)?getAddress(value):'';}

async function call(url,contract,fn,args){
  const data=namesInterface.encodeFunctionData(fn,args);
  const {result}=await rpc(url,'eth_call',[{to:contract,data},'latest'],5000);
  const decoded=namesInterface.decodeFunctionResult(fn,result);return decoded.length===1?decoded[0]:decoded;
}

export async function lookupName(url,contract,input){
  const name=normalizeName(input);
  if(!NAME_PATTERN.test(name))return {name,valid:false};
  const [record,available,price]=await Promise.all([call(url,contract,'recordOf',[name]),call(url,contract,'available',[name]),call(url,contract,'price',[name,1])]);
  const [owner,addr,expires,active]=record;
  return {name,fullName:`${name}.ieum`,valid:true,available,active,
    owner:owner===ZERO?null:owner,address:active&&addr!==ZERO?addr:null,
    expiresAt:Number(expires)?new Date(Number(expires)*1000).toISOString():null,
    yearlyPrice:formatEther(price),yearlyPriceWei:price.toString()};
}

export async function reverseName(url,contract,address){
  const name=await call(url,contract,'nameOf',[getAddress(address)]);
  return name?`${name}.ieum`:null;
}

// 지갑(MetaMask 등)이 그대로 보낼 수 있는 등록 거래. 서버는 서명하지 않습니다.
export function registerRequest(contract,{name,owner,years,valueWei}){
  return {to:contract,value:'0x'+BigInt(valueWei).toString(16),data:namesInterface.encodeFunctionData('register',[normalizeName(name),owner?getAddress(owner):ZERO,Number(years)])};
}
