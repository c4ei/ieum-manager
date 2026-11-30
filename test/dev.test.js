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
  assert.match(server,/\/\^\\\/dev\\\/templates\\\/\(IeumToken\|IeumBadge\|GameItems\|Escrow\|MatchEscrow\)\\\.sol\$\//);
  const html=await readFile(new URL('../public/dev.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/<script>(?!<\/script>)|\sstyle="|\son[a-z]+="/i);
});

test('개발 문서·예제에 비밀값이 없다',async()=>{
  for(const f of ['devkit/README.md','devkit/hardhat/hardhat.config.cjs','devkit/examples/game-server.mjs','public/dev.js']){
    const s=await readFile(new URL(`../${f}`,import.meta.url),'utf8');
    assert.doesNotMatch(s,/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/,f);
  }
});
