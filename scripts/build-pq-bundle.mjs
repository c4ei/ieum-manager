// lib/pq-browser.js를 웹 지갑용 public/vendor/ieum-pq.js(window.IeumPQ)로 묶습니다. 서버에서는 돌리지 않고, 묶은 파일을 커밋합니다.
// ethers는 페이지가 이미 /vendor/ethers.umd.min.js로 싣고 있어 window.ethers를 씁니다.
// 사용: node scripts/build-pq-bundle.mjs   (npx로 esbuild를 받아 씁니다)
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),dir=mkdtempSync(join(tmpdir(),'ieum-pq-'));
const shim=join(dir,'ethers-shim.js');
writeFileSync(shim,'const e=globalThis.ethers;export const Mnemonic=e.Mnemonic,SigningKey=e.SigningKey,getBytes=e.getBytes,hexlify=e.hexlify,keccak256=e.keccak256;\n');
try{
  execFileSync('npx',['--yes','esbuild@0.28.2','lib/pq-browser.js','--bundle','--minify','--format=iife','--global-name=IeumPQ','--target=es2020',`--alias:ethers=${shim}`,'--legal-comments=eof','--outfile=public/vendor/ieum-pq.js'],{cwd:root,stdio:'inherit'});
}finally{rmSync(dir,{recursive:true,force:true});}
