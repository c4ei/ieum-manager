import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const NAMES=['Escrow','GameItems','IeumBadge','IeumToken','MatchEscrow'];

test('템플릿 5종이 경고 없이 컴파일된다(solc 0.8.28, cancun)',async()=>{
  const solc=require('solc');
  const sources={};for(const n of NAMES)sources[`${n}.sol`]={content:await readFile(new URL(`../contracts/templates/${n}.sol`,import.meta.url),'utf8')};
  const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources,settings:{optimizer:{enabled:true,runs:200},evmVersion:'cancun',outputSelection:{'*':{'*':['evm.deployedBytecode.object']}}}})));
  assert.deepEqual((out.errors||[]).map(e=>e.formattedMessage),[]);
  for(const n of NAMES){const size=out.contracts[`${n}.sol`][n].evm.deployedBytecode.object.length/2;assert.ok(size>0&&size<24576,`${n} ${size}B`);}
});

test('스타터 킷의 템플릿 사본이 원본과 같다',async()=>{
  for(const dir of ['devkit/hardhat/contracts','devkit/foundry/src']){
    assert.deepEqual((await readdir(new URL(`../${dir}`,import.meta.url))).sort(),NAMES.map(n=>`${n}.sol`));
    for(const n of NAMES)assert.equal(await readFile(new URL(`../${dir}/${n}.sol`,import.meta.url),'utf8'),await readFile(new URL(`../contracts/templates/${n}.sol`,import.meta.url),'utf8'),`${dir}/${n}.sol`);
  }
});

test('놀이터 라우트: wasm 허용은 워커에만, 템플릿은 허용 목록만',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/pathname==='\/dev'\?'dev\.html'/);
  assert.match(server,/\/dev-worker\.js'\)\{[\s\S]{0,200}'wasm-unsafe-eval'/);
  assert.equal(server.match(/wasm-unsafe-eval/g).length,1);
  assert.ok(server.includes(String.raw`/^\/dev\/templates\/((?:IeumToken|IeumBadge|GameItems|Escrow|MatchEscrow)\.sol|(?:ScriptPiggy|ScriptCoin|ScriptTemplates|ScriptEscrow)\.ieum)$/`));
  const html=await readFile(new URL('../public/dev.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<script>(?!<\/script>)|\sstyle="|\son[a-z]+="/i);
});

test('개발 문서·예제에 비밀값이 없다',async()=>{
  for(const f of ['devkit/README.md','devkit/hardhat/hardhat.config.cjs','devkit/examples/game-server.mjs','public/dev.js']){
    const s=await readFile(new URL(`../${f}`,import.meta.url),'utf8');
    assert.doesNotMatch(s,/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/,f);
  }
});

async function devScript(){
  const vm=await import('node:vm');const {ethers}=await import('ethers');
  const src=(await readFile(new URL('../public/dev.js',import.meta.url),'utf8')).replace(/\ninit\(\);\s*$/,'\n');
  const ctx=vm.createContext({window:{ethers},location:{origin:'http://localhost'},localStorage:{getItem:()=>null,setItem(){}},document:{},fetch:async()=>({json:async()=>({})})});
  return vm.runInContext(`${src};({parseArg,show,hint,useToken:u=>{target={unit:u};}})`,ctx);
}

test('놀이터 금액 입력: IEUM·토큰 단위와 알 수 없는 단위',async()=>{
  const d=await devScript(),unit={symbol:'DTC',decimals:18};
  assert.equal(await d.parseArg('uint256','10',unit),10n);
  assert.equal(await d.parseArg('uint256','10 DTC',unit),10n*10n**18n);
  assert.equal(await d.parseArg('uint256','2.5 dtc',unit),25n*10n**17n);
  assert.equal(await d.parseArg('uint256','3개',{symbol:'GOLD',decimals:2}),300n);
  assert.equal(await d.parseArg('uint256','1.5 IEUM'),15n*10n**17n);
  await assert.rejects(d.parseArg('uint256','10 DTC'),/단위/);
  assert.match(d.hint('uint256',unit),/10 DTC/);
});

test('놀이터 결과 표시: 토큰 계약은 토큰 단위, 그 밖에는 IEUM',async()=>{
  const d=await devScript();
  assert.equal(d.show(10n**21n,'uint256'),'1000000000000000000000 (≈ 1000.0 IEUM)');
  d.useToken({symbol:'DTC',decimals:18});
  assert.equal(d.show(10n**21n,'uint256'),'1000000000000000000000 (≈ 1000.0 DTC)');
  assert.equal(d.show(10n,'uint256'),'10');
  d.useToken({symbol:'GOLD',decimals:0});
  assert.equal(d.show(500n,'uint256'),'500');
});

test('이음 스크립트 템플릿 4개가 번들 컴파일러로 Solidity가 된다',async()=>{
  const IS=await import('../public/vendor/ieum-script.js');
  for(const id of ['ScriptPiggy','ScriptCoin','ScriptTemplates','ScriptEscrow']){
    const r=IS.toSolidity(await readFile(new URL(`../contracts/templates/${id}.ieum`,import.meta.url),'utf8'),{file:`${id}.ieum`});
    assert.equal(r.ok,true,id+JSON.stringify(r.errors));
    assert.match(r.solidity,/pragma solidity \^0\.8\.24;/);
  }
  const dev=await readFile(new URL('../public/dev.js',import.meta.url),'utf8');
  assert.match(dev,/import\('\/vendor\/ieum-script\.js\?v=10073'\)/);
  assert.match(dev,/PQ\.signPqEvm\(/);
  assert.doesNotMatch(dev,/eth_sendRawTransaction/);
});
