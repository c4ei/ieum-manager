import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('whitepaper exposes both languages, risk notice, sources, and repositories',async()=>{
  const html=await read('public/whitepaper.html');
  for(const expected of ['data-document="ko"','data-document="en"','not investment advice','투자 권유','100 ms–5 s','ieum-chain','ieum-wallet','ieum-cold-wallet','ieum-manager','application/ld+json','v1.0 · 2026.12','ML-DSA-65','X25519 + ML-KEM-768','ML-DSA 이중 서명','ML-DSA dual signatures','210,000,000 IEUM','21,000,000 IEUM (10%)','188,929,900.003 IEUM (90%)','70,099.997 IEUM','2026-12-06','ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6']) assert.ok(html.includes(expected),`missing ${expected}`);
  for(const old of ['secp256k1','Ethereum 계열','Ethereum-style','Familiar accounts','익숙한 계정과 RPC','2026.08']) assert.ok(!html.includes(old),`stale ${old}`);
});

test('whitepaper is discoverable from home and sitemap',async()=>{
  const [home,sitemap]=await Promise.all([read('public/index.html'),read('public/sitemap.xml')]);
  assert.match(home,/href="\/whitepaper\.html"/);
  assert.match(sitemap,/https:\/\/iem\.aah\.name\/whitepaper\.html/);
});
