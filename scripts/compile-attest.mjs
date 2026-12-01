// IeumAttest.sol 을 컴파일해 contracts/IeumAttest.json 을 만든다: node scripts/compile-attest.mjs
import solc from 'solc';import {readFileSync,writeFileSync} from 'node:fs';
const src=readFileSync(new URL('../contracts/IeumAttest.sol',import.meta.url),'utf8');
const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'IeumAttest.sol':{content:src}},settings:{optimizer:{enabled:true,runs:200},evmVersion:'cancun',outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}})));
for(const e of out.errors||[])console.error(e.formattedMessage);
const c=out.contracts['IeumAttest.sol'].IeumAttest;
writeFileSync(new URL('../contracts/IeumAttest.json',import.meta.url),JSON.stringify({contractName:'IeumAttest',compiler:`solc ${solc.version()} optimizer 200 evm cancun`,abi:c.abi,bytecode:'0x'+c.evm.bytecode.object})+'\n');
console.log('bytes',c.evm.bytecode.object.length/2);
