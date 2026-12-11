import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(`../${path}`,import.meta.url),'utf8');

test('whitepaper exposes both languages, risk notice, sources, and repositories',async()=>{
  const html=await read('public/whitepaper.html');
  for(const expected of ['data-document="ko"','data-document="en"','not investment advice','투자 권유','100 ms–5 s','ieum-chain','ieum-wallet','ieum-cold-wallet','ieum-manager','application/ld+json','v1.0 · 2026.12','ML-DSA-65','X25519 + ML-KEM-768','ML-DSA 이중 서명','ML-DSA dual signatures','210,000,000 IEUM','21,000,000 IEUM (10%)','188,929,900.003 IEUM (90%)','70,099.997 IEUM','2026-12-06','ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6']) assert.ok(html.includes(expected),`missing ${expected}`);
  for(const old of ['0x 계정, secp256k1','0x accounts, secp256k1','Ethereum 계열','Ethereum-style','Familiar accounts','익숙한 계정과 RPC','2026.08']) assert.ok(!html.includes(old),`stale ${old}`);
});

test('whitepaper is discoverable from home and sitemap',async()=>{
  const [home,sitemap]=await Promise.all([read('public/index.html'),read('public/sitemap.xml')]);
  assert.match(home,/href="\/whitepaper\.html"/);
  assert.match(sitemap,/https:\/\/iem\.aah\.name\/whitepaper\.html/);
});

test('whitepaper positions IEUM against Bitcoin quantum risk with FAQ in body and JSON-LD',async()=>{
  const html=await read('public/whitepaper.html');
  const {WP_FAQ,renderWpFaq}=await import('../lib/whitepaper-content.js');
  for(const expected of ['양자내성 암호화폐','quantum-resistant cryptocurrency','기존 암호화폐','BIP-360','id="why-pq"','id="faq"','100 IEUM','이음 스크립트']) assert.ok(html.includes(expected),`missing ${expected}`);
  for(const lang of ['ko','en']){
    assert.ok(html.includes(renderWpFaq(lang)),`FAQ body ${lang} out of sync`);
    for(const x of WP_FAQ[lang]) assert.ok(html.includes(JSON.stringify(x.q).slice(1,-1)),`FAQ LD ${lang}`);
  }
  assert.equal((html.match(/"@type":"FAQPage"/g)||[]).length,2);
  for(const expected of ['최신 공식판','latest official edition','ML-DSA-44','id="governance"','id="governance-en"','id="risks"','id="risks-en"','계약으로 잠근 락업은 아직 없습니다','no contract-enforced lockup','2,100,000 IEUM','거래 해시 공개','체인·노드 운영, 지갑·보안, 커뮤니티·공시','chain and node operations, wallets and security, and community and disclosure','발행 법인이 없으며','외부 보안 감사를 아직 받지 않았습니다','nonce','1,000 IEUM','csrc.nist.gov/pubs/fips/204']) assert.ok(html.includes(expected),`missing ${expected}`);
  assert.ok(!html.includes('Ed25519'),'Bitcoin signature should be ECDSA/Schnorr');
  for(const doc of ['docs/WHITEPAPER_KO.md','docs/WHITEPAPER_EN.md']){const md=await read(doc);assert.ok(md.includes('https://iem.aah.name/whitepaper.html'),`${doc} canonical`);assert.ok(!md.includes('Ed25519'),`${doc} Ed25519`);}
  const llms=await read('public/llms.txt');
  for(const expected of ['양자내성 암호화폐','210,000,000','https://iem.aah.name/whitepaper.html','투자 권유가 아닙니다']) assert.ok(llms.includes(expected),`llms ${expected}`);
});
