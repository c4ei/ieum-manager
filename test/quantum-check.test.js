import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {checkAddress,checkBtc,checkEth,classify,riskOf} from '../lib/quantum-check.js';
import {QC_FAQ} from '../lib/quantum-check-faq.js';

test('classify: Bitcoin address types and checksums, Ethereum checksum',()=>{
  const t=a=>classify(a)?.type;
  assert.equal(t('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'),'p2pkh');assert.equal(t('3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'),'p2sh');
  assert.equal(t('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'),'p2wpkh');assert.equal(t('bc1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3qccfmv3'),'p2wsh');
  assert.equal(t('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'),'p2tr');
  assert.equal(classify('BC1QAR0SRRR7XFKVY5L643LYDNW9RE59GTZZWF5MDQ').address,'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq');
  assert.equal(classify('0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae').address,'0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe');
  for(const bad of ['1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb','bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdx','tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx','0x123','','hello'])assert.equal(classify(bad),null,bad);
});

test('risk levels',()=>{
  assert.equal(riskOf({exposed:true,hasBalance:true}),'high');assert.equal(riskOf({exposed:true,hasBalance:false}),'medium');
  assert.equal(riskOf({exposed:false,hasBalance:true}),'low');assert.equal(riskOf({exposed:false,hasBalance:false}),'none');assert.equal(riskOf({contract:true}),'unknown');
});

const esplora=(c,m={})=>async()=>({ok:true,status:200,json:async()=>({chain_stats:{funded_txo_count:0,funded_txo_sum:0,spent_txo_count:0,spent_txo_sum:0,tx_count:0,...c},mempool_stats:{funded_txo_count:0,funded_txo_sum:0,spent_txo_count:0,spent_txo_sum:0,tx_count:0,...m}})});
test('Bitcoin: spending exposes the key, Taproot is always exposed, mempool counts, API fallback',async()=>{
  const wpkh=classify('bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'),tr=classify('bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0');
  let r=await checkBtc(wpkh,{fetchFn:esplora({funded_txo_count:2,funded_txo_sum:300000,spent_txo_count:1,spent_txo_sum:100000})});
  assert.equal(r.risk,'high');assert.equal(r.balance,'0.002');assert.deepEqual(r.reasons,['spent-reveals-key','reused']);
  r=await checkBtc(wpkh,{fetchFn:esplora({funded_txo_count:1,funded_txo_sum:5000})});assert.equal(r.risk,'low');assert.equal(r.exposed,false);
  r=await checkBtc(wpkh,{fetchFn:esplora({funded_txo_count:1,funded_txo_sum:5000},{spent_txo_count:1,spent_txo_sum:5000})});assert.equal(r.risk,'medium');
  r=await checkBtc(tr,{fetchFn:esplora({funded_txo_count:1,funded_txo_sum:5000})});assert.equal(r.risk,'high');assert.deepEqual(r.reasons,['taproot-key']);
  const seen=[];const f=async url=>{seen.push(url);if(url.startsWith('http://a'))throw new Error('down');return esplora({})();};
  r=await checkBtc(wpkh,{fetchFn:f,apis:['http://a','http://b']});assert.equal(r.risk,'none');assert.deepEqual(seen.map(u=>u.slice(0,8)),['http://a','http://b']);
});

const rpc=(nonce,bal,code='0x')=>async(url,{body})=>{const m=JSON.parse(body);const result={eth_getTransactionCount:nonce,eth_getBalance:bal,eth_getCode:code}[m.method];return {json:async()=>({jsonrpc:'2.0',id:1,result})};};
test('Ethereum: nonce>0 exposes the key, contracts are unknown, EIP-7702 delegation stays an account',async()=>{
  const info=classify('0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae');
  assert.equal((await checkEth(info,{fetchFn:rpc('0x2','0xde0b6b3a7640000')})).risk,'high');
  assert.equal((await checkEth(info,{fetchFn:rpc('0x0','0xde0b6b3a7640000')})).risk,'low');
  assert.equal((await checkEth(info,{fetchFn:rpc('0x1','0x0')})).risk,'medium');
  const c=await checkEth(info,{fetchFn:rpc('0x1','0x1','0x6080')});assert.equal(c.risk,'unknown');assert.equal(c.type,'contract');
  const d=await checkEth(info,{fetchFn:rpc('0x3','0x1','0xef0100'+'11'.repeat(20))});assert.equal(d.type,'eoa');assert.equal(d.risk,'high');assert.ok(d.reasons.includes('delegated'));
  await assert.rejects(checkAddress('nope'),e=>e.status===400);
});

test('pages, FAQ text, routes and privacy (POST only)',async()=>{
  for(const [file,lang] of [['quantum-check.html','ko'],['en-quantum-check.html','en']]){
    const html=await readFile(new URL(`../public/${file}`,import.meta.url),'utf8');
    for(const f of QC_FAQ[lang])assert.ok(html.includes(f.q)&&html.includes(f.a),f.q);
    assert.match(html,/"@type":"FAQPage"/);assert.match(html,/quantum-check\.js\?v=/);assert.match(html,/i18n\.js\?v=/);
  }
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'/api/quantum/check'","'quantum-check.html'","'en-quantum-check.html'","if(req.method!=='POST')"])assert.ok(server.includes(s),s);
  const js=await readFile(new URL('../public/quantum-check.js',import.meta.url),'utf8');assert.match(js,/method:'POST'/);assert.doesNotMatch(js,/searchParams\.set\('address'/);
});

test('share preview: risk-only titles, unknown values ignored, no address in share code',async()=>{
  const {shareMeta}=await import('../lib/quantum-check.js');
  const html='<meta property="og:title" content="A"><meta property="og:description" content="B">';
  assert.match(shareMeta(html,'ko','high'),/content="내 코인 주소의 양자 위험: 높음"/);
  assert.match(shareMeta(html,'en','low'),/quantum risk: LOW/);
  assert.equal(shareMeta(html,'ko','"><script>'),html);assert.equal(shareMeta(html,'fr','high'),html);
  const js=await readFile(new URL('../public/quantum-check.js',import.meta.url),'utf8');
  assert.match(js,/\?r=\$\{risk\}&utm_source=share/);assert.doesNotMatch(js,/r=\$\{risk\}[^`]*address/);
  for(const f of ['quantum-check.html','en-quantum-check.html'])assert.match(await readFile(new URL(`../public/${f}`,import.meta.url),'utf8'),/0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045/);
});
