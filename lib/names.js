// .ieum 이름 서비스(IeumNames 계약) 조회. 읽기는 eth_call이라 블록·거래를 만들지 않습니다.
import {readFileSync} from 'node:fs';
import {Interface,formatEther,getAddress,isAddress,zeroPadValue} from 'ethers';
import {rpc} from './rpc.js';
import {keccak256,toUtf8Bytes} from 'ethers';
const keccakName=name=>keccak256(toUtf8Bytes(name));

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

export const PRICE_LABELS=['3글자','4글자','5글자','6글자','7글자 이상'];
export async function priceTable(url,contract){
  const prices=await call(url,contract,'priceTable',[]);
  return prices.map((wei,i)=>({length:PRICE_LABELS[i],yearlyPrice:formatEther(wei),yearlyPriceWei:wei.toString()}));
}

// 주소가 지금 가진 이름 목록: 그 주소로 들어온 ERC-721 Transfer 로그를 찾고 현재 소유자를 다시 확인합니다.
export async function ownedNames(url,contract,address,fromBlock=process.env.IEUM_NAMES_FROM_BLOCK||'0x0'){
  const owner=getAddress(address),transfer=namesInterface.getEvent('Transfer').topicHash,registered=namesInterface.getEvent('Registered').topicHash;
  const logs=(await rpc(url,'eth_getLogs',[{address:contract,fromBlock,toBlock:'latest',topics:[transfer,null,zeroPadValue(owner,32)]}],10000)).result||[];
  const ids=[...new Set(logs.map(log=>log.topics[3]))].slice(-200),names=[];
  for(const id of ids){
    const reg=(await rpc(url,'eth_getLogs',[{address:contract,fromBlock,toBlock:'latest',topics:[registered,id]}],10000)).result||[];
    if(!reg.length)continue;
    const name=namesInterface.parseLog(reg.at(-1)).args.name,info=await lookupName(url,contract,name);
    if(info.owner&&getAddress(info.owner)===owner)names.push(info);
  }
  return names.sort((a,b)=>a.name.localeCompare(b.name));
}

// 지갑(MetaMask 등)이 그대로 보낼 거래. 서버는 서명하지 않습니다.
export function buildNameTx(contract,action,{name,owner,from,to,addr,years,valueWei,key,value}={}){
  const n=normalizeName(name),hex=v=>'0x'+BigInt(v||0).toString(16);
  switch(action){
    case 'register':return {to:contract,value:hex(valueWei),data:namesInterface.encodeFunctionData('register',[n,owner?getAddress(owner):ZERO,Number(years)])};
    case 'renew':return {to:contract,value:hex(valueWei),data:namesInterface.encodeFunctionData('renew',[n,Number(years)])};
    case 'setAddr':return {to:contract,value:'0x0',data:namesInterface.encodeFunctionData('setAddr',[n,getAddress(addr)])};
    case 'setPrimary':return {to:contract,value:'0x0',data:namesInterface.encodeFunctionData('setPrimary',[n])};
    case 'setText':return {to:contract,value:'0x0',data:namesInterface.encodeFunctionData('setText',[n,String(key),String(value)])};
    case 'transfer':return {to:contract,value:'0x0',data:namesInterface.encodeFunctionData('transferFrom',[getAddress(from),getAddress(to),tokenIdOf(n)])};
    default:throw new Error('지원하지 않는 작업입니다.');
  }
}
export function tokenIdOf(name){return BigInt(keccakName(normalizeName(name)));}
export const registerRequest=(contract,opts)=>buildNameTx(contract,'register',opts);
