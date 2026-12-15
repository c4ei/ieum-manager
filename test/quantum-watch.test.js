import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHmac} from 'node:crypto';
import {checkWebhookUrl,deliverEvents,diffResult,mailOf,privateIp,processWatches,signBody} from '../lib/quantum-watch.js';

const pub=async()=>[{address:'93.184.216.34'}];

test('webhook URL: https only, no credentials, no private or internal targets',async()=>{
  assert.equal(await checkWebhookUrl('https://hooks.example.com/ieum',{resolve:pub}),'https://hooks.example.com/ieum');
  assert.equal(await checkWebhookUrl('',{resolve:pub}),'');
  for(const bad of ['http://hooks.example.com/x','https://user:pw@hooks.example.com/','https://localhost/x','https://db.internal/x','https://127.0.0.1/x','https://[::1]/x','https://10.0.0.5/x','not a url'])
    await assert.rejects(checkWebhookUrl(bad,{resolve:pub}),e=>e.status===400,bad);
  await assert.rejects(checkWebhookUrl('https://evil.example.com/',{resolve:async()=>[{address:'192.168.1.10'}]}),e=>e.status===400);
  await assert.rejects(checkWebhookUrl('https://evil.example.com/',{resolve:async()=>[{address:'93.184.216.34'},{address:'::ffff:127.0.0.1'}]}),e=>e.status===400);
  for(const ip of ['169.254.169.254','172.16.0.1','100.64.0.1','0.0.0.0','fd00::1','fe80::1'])assert.ok(privateIp(ip),ip);
  for(const ip of ['8.8.8.8','172.32.0.1','2606:4700::1111'])assert.ok(!privateIp(ip),ip);
});

test('diffResult: first check is a baseline; risk, key exposure and balance changes are reported',()=>{
  const a={risk:'low',exposed:false,balance:'1.5'};
  assert.deepEqual(diffResult(null,a),[]);
  assert.deepEqual(diffResult(a,{...a}),[]);
  assert.deepEqual(diffResult(a,{risk:'high',exposed:true,balance:'0.2'}).map(e=>e.kind),['risk','exposed','balance']);
  assert.deepEqual(diffResult(a,{...a,balance:'2'}),[{kind:'balance',before:'1.5',after:'2'}]);
});

test('webhook signature is HMAC-SHA256 over "timestamp.body"',()=>{
  const body='{"a":1}';
  assert.equal(signBody('whsec_x',body,1700000000),'sha256='+createHmac('sha256','whsec_x').update('1700000000.{"a":1}').digest('hex'));
});

test('alert mail is bilingual and names the change',()=>{
  const m=mailOf({kind:'risk',before:'low',after:'high',result:{risk:'high'}},{address:'bc1qexample',label:'콜드월렛'});
  assert.match(m.subject,/위험도가 바뀌었어요/);assert.match(m.text,/Risk level changed/);assert.match(m.text,/낮음 \(low\) → 높음 \(high\)/);assert.match(m.text,/콜드월렛 \(bc1qexample\)/);
});

function fakePool(rows,{quotaLeft=true}={}){
  const log=[];
  const query=async(sql,params)=>{log.push([sql.trim().replace(/\s+/g,' ').slice(0,60),params]);
    if(sql.includes('FROM ieum_quantum_watches w JOIN'))return {rows};
    if(sql.startsWith('SELECT used'))return {rows:[{used:quotaLeft?0:100}]};
    return {rows:[],rowCount:1};};
  return {log,pool:{query,connect:async()=>({query,release(){}})}};
}
const month=new Date(Date.now()+9*3600_000).toISOString().slice(0,7);
const watch=over=>({id:'w1',account_id:'a1',owner:'tester@example.com',plan:'free',monthly_quota:100,plan_until:null,disabled:false,address:'bc1qexample',chain:'btc',label:'',
  notify_email:true,webhook_url:'https://hooks.example.com/x',webhook_secret:'whsec_t',billed_month:month,fail_count:0,last_result:{risk:'low',exposed:false,balance:'1'},...over});

test('processWatches stores the new result and queues one event per change for mail and webhook',async()=>{
  const {pool,log}=fakePool([watch()]);
  assert.equal(await processWatches({pool,check:async()=>({chain:'btc',type:'p2wpkh',risk:'high',exposed:true,balance:'0',unit:'BTC',reasons:['spent']})}),1);
  assert.ok(log.some(([s,p])=>s.startsWith('UPDATE ieum_quantum_watches SET last_result')&&JSON.parse(p[1]).risk==='high'));
  const ev=log.filter(([s])=>s.startsWith('INSERT INTO ieum_quantum_watch_events'));
  assert.deepEqual(ev.map(([,p])=>p[1]),['risk','exposed','balance']);assert.deepEqual(ev[0][1].slice(5),['pending','pending']);
  assert.ok(!log.some(([s])=>s.startsWith('UPDATE ieum_proof_usage')),'already billed this month');
});

test('processWatches bills a new month once, and pauses the watch when the limit is used up',async()=>{
  let r=fakePool([watch({billed_month:'2000-01'})]);
  await processWatches({pool:r.pool,check:async()=>({risk:'low',exposed:false,balance:'1'})});
  assert.ok(r.log.some(([s])=>s.startsWith('UPDATE ieum_proof_usage SET used=used+1')));
  r=fakePool([watch({billed_month:'2000-01'})],{quotaLeft:false});
  let checked=false;await processWatches({pool:r.pool,check:async()=>{checked=true;return {};}});
  assert.equal(checked,false);assert.ok(r.log.some(([s])=>s.startsWith("UPDATE ieum_quantum_watches SET status='quota'")));
});

test('processWatches backs off on lookup failure without alerting',async()=>{
  const {pool,log}=fakePool([watch({fail_count:2})]);
  await processWatches({pool,check:async()=>{throw new Error('esplora down');}});
  const u=log.find(([s])=>s.startsWith('UPDATE ieum_quantum_watches SET fail_count'));assert.equal(u[1][1],'esplora down');assert.equal(u[1][3],60);
  assert.ok(!log.some(([s])=>s.startsWith('INSERT INTO ieum_quantum_watch_events')));
});

test('deliverEvents sends mail and a signed webhook, and retries a failing webhook',async()=>{
  const ev={id:7,watch_id:'w1',kind:'risk',before:'low',after:'high',result:{risk:'high'},created_at:new Date(),email_state:'pending',webhook_state:'pending',attempts:0,
    address:'bc1qexample',chain:'btc',label:'',webhook_url:'https://hooks.example.com/x',webhook_secret:'whsec_t',notify_email:true,owner:'tester@example.com'};
  const updates=[],mails=[],posts=[];
  const query=async(sql,p)=>{if(sql.includes('FROM ieum_quantum_watch_events e'))return {rows:[ev]};updates.push(p);return {rows:[]};};
  await deliverEvents({query,mailer:{sendMail:async m=>mails.push(m)},post:async(url,o)=>{posts.push(o);return {status:200};}});
  assert.equal(mails[0].to,'tester@example.com');
  const sig=posts[0].headers['x-ieum-signature'],ts=posts[0].headers['x-ieum-timestamp'];
  assert.equal(sig,signBody('whsec_t',posts[0].body,ts));assert.equal(JSON.parse(posts[0].body).type,'quantum.watch.risk');
  assert.deepEqual(updates[0].slice(1,3),['sent','sent']);
  updates.length=0;
  await deliverEvents({query:async(sql,p)=>{if(sql.includes('FROM ieum_quantum_watch_events e'))return {rows:[{...ev,email_state:'sent'}]};updates.push(p);return {rows:[]};},mailer:null,post:async()=>({status:500})});
  assert.deepEqual(updates[0].slice(1,3),['sent','pending']);assert.match(updates[0][3],/HTTP 500/);
});

test('watch routes, migration, worker, UI and docs are wired',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.65'","quantumWatchApi","parts[0]==='watches'","setInterval(runQuantumWatch","purgeWatchEvents","createAlertMailer"])assert.ok(server.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.65.sql',import.meta.url),'utf8');for(const t of ['ieum_quantum_watches','ieum_quantum_watch_events','ON DELETE CASCADE','lower(address)'])assert.ok(sql.includes(t),t);
  const html=await readFile(new URL('../public/proof-api.html',import.meta.url),'utf8');for(const s of ['qwatch-card','/api/proof/v1/quantum/watches','x-ieum-signature'])assert.ok(html.toLowerCase().includes(s.toLowerCase()),s);
});
