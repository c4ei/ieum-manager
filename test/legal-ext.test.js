import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
process.env.IEUM_MANAGER_CONFIG=new URL('../config.example.json',import.meta.url).pathname;
process.env.IEUM_MANAGER_PORT='0';
const {legalPage,purgeIpUsage}=await import('../server.js');

const pub=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');

test('개인정보처리방침·약관: 문의 이메일은 환경 변수로만, 없으면 GitHub Issues', async()=>{
  for(const f of ['privacy.html','terms.html']){
    const html=await pub(f);
    assert.match(html,/\{\{CONTACT_EMAIL\}\}/,f);
    assert.doesNotMatch(html,/@gmail\.com|@eduwill|@naver/,'저장소에 실제 이메일을 넣지 않음');
    const withMail=legalPage(html,'help@example.org');
    assert.doesNotMatch(withMail,/\{\{CONTACT_EMAIL\}\}/);
    assert.match(withMail,/mailto:help@example\.org/);
    const none=legalPage(html,'');
    assert.doesNotMatch(none,/\{\{CONTACT_EMAIL\}\}/);
    assert.match(none,/github\.com\/c4ei\/ieum-manager\/issues/);
    assert.match(legalPage(html,'a"<b@x.io'),/a&quot;&lt;b@x\.io/);
  }
  const privacy=await pub('privacy.html');
  for(const s of ['보유 기간','90일','id="extension"','irpc.aah.name','Chrome extension'])assert.ok(privacy.includes(s),s);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/pathname==='\/privacy'\?'privacy\.html'/);
  assert.match(server,/pathname==='\/terms'\?'terms\.html'/);
});

test('남용 방지 IP 기록 90일 정리', async()=>{
  const sql=[];await purgeIpUsage(async q=>{sql.push(q);return {rowCount:0};});
  assert.ok(sql.some(q=>/DELETE FROM ieum_ip_daily_usage WHERE day<current_date-90/.test(q)));
  assert.ok(sql.some(q=>/UPDATE ieum_web_wallets SET created_ip=''.*90 days/.test(q)));
});

test('안전거래·공증: 크롬 확장(window.ieum)이 있으면 확장으로 서명', async()=>{
  for(const f of ['escrow.js','proof.js']){
    const js=await pub(f);
    assert.match(js,/ieum_requestAccounts/,f);
    assert.match(js,/method:'ieum_sendTransaction',params:\[\{to:tx\.to,data,value:ethers\.toQuantity\(/,f);
    assert.match(js,/if\(wallet\.ext\)/,f);
    assert.match(js,/PQ\.signPqEvm\(pq,/,'웹 지갑 서명도 그대로');
    assert.match(js,/function touch\(\)\{if\(!wallet\|\|wallet\.ext\)return;/,f);
  }
  const bar=await pub('site-bar.js');
  for(const s of ['/privacy','/terms','github.com/c4ei/ieum-extension'])assert.ok(bar.includes(s),s);
});

test('홍보 단축 주소(/go/…)는 검색에서 빠지도록 noindex', async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/url\.pathname\.startsWith\('\/go\/'\)[^\n]*'x-robots-tag':'noindex, nofollow'/);
});
