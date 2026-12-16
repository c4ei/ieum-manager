import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {goRedirect,normalizeEvent,recordEvent,funnelReport,kstDay} from '../lib/funnel.js';

test('short links redirect to known pages with utm_source',()=>{
  assert.equal(goRedirect('/go/threads'),'/quantum/check?utm_source=threads');
  assert.equal(goRedirect('/go/AAH/api'),'/proof/api?utm_source=aah');
  assert.equal(goRedirect('/go/threads-en/en-check/'),'/en/quantum/check?utm_source=threads-en');
  assert.equal(goRedirect('/go/aah/start'),'/start.html?utm_source=aah');
  assert.equal(goRedirect('/go/aah/explorer'),'/explorer?utm_source=aah');
  assert.equal(goRedirect('/go/threads-1216/whitepaper'),'/whitepaper.html?utm_source=threads-1216');
  for(const bad of ['/go/','/go/x/evil','/go/<script>','/go/a/b/c','/go/'+'a'.repeat(40)])assert.equal(goRedirect(bad),null,bad);
});

test('beacon input is validated; paid cannot be sent from browsers',()=>{
  const v='abcdefghijklmnopqrstuvwx';
  assert.deepEqual(normalizeEvent({e:'view',v,p:'check',s:'Threads'}),{event:'view',vid:v,page:'check',source:'threads'});
  assert.equal(normalizeEvent({e:'view',v,p:'nope',s:''}).page,'other');
  assert.equal(normalizeEvent({e:'view',v,s:'<b>x'}).source,'bx');
  for(const bad of [{e:'paid',v},{e:'hack',v},{e:'view',v:'short'},null])assert.equal(normalizeEvent(bad),null);
});

test('recordEvent counts totals and first-seen visitors without storing the visitor id',async()=>{
  const seen=new Set(),daily=new Map(),log=[];
  const query=async(sql,p)=>{log.push(p);
    if(sql.startsWith('INSERT INTO ieum_funnel_seen')){if(seen.has(p[1]))return {rowCount:0};seen.add(p[1]);return {rowCount:1};}
    const k=p.slice(0,4).join('|'),r=daily.get(k)||{n:0,u:0};r.n++;r.u+=p[4];daily.set(k,r);return {rowCount:1};};
  const now=new Date('2026-12-16T01:00:00Z');
  await recordEvent(query,{event:'view',source:'threads',page:'check',vid:'visitor-aaaaaaaaaaaa'},now);
  await recordEvent(query,{event:'view',source:'threads',page:'check',vid:'visitor-aaaaaaaaaaaa'},now);
  await recordEvent(query,{event:'view',source:'threads',page:'check',vid:'visitor-bbbbbbbbbbbb'},now);
  assert.deepEqual(daily.get('2026-12-16|view|threads|check'),{n:3,u:2});
  assert.ok(!JSON.stringify(log).includes('visitor-aaaa'),'raw visitor id is never written');
  assert.equal(kstDay(new Date('2026-12-15T16:00:00Z')),'2026-12-16','days follow Korea time');
});

test('report sums steps, sources, daily rows and page views',async()=>{
  const rows=[{day:'2026-12-15',event:'view',source:'threads',page:'check',n:10,u:6},{day:'2026-12-15',event:'view',source:'direct',page:'home',n:4,u:3},
    {day:'2026-12-16',event:'check',source:'threads',page:'check',n:5,u:4},{day:'2026-12-16',event:'paid',source:'threads',page:'report',n:1,u:0}];
  const r=await funnelReport(async()=>({rows}),7);
  assert.deepEqual(r.steps.view,{n:14,u:9});assert.equal(r.steps.paid.n,1);
  assert.deepEqual(r.sources[0],{source:'threads',view:6,check:5,login:0,job:0,order:0,paid:1});
  assert.deepEqual(r.pages,{check:10,home:4});assert.equal(r.daily.length,2);
});

test('funnel wiring: beacon route, short links, admin page, paid counted at settlement, pages load the beacon',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.68'","url.pathname==='/api/funnel'","url.pathname.startsWith('/go/')","/api/admin/funnel","funnel-admin.html","purgeFunnel"])assert.ok(server.includes(s),s);
  const pay=await readFile(new URL('../lib/proof-pay.js',import.meta.url),'utf8');assert.ok(pay.includes("event:'paid'"));
  for(const f of ['index','quantum-check','en-quantum-check','proof-api','join','wallet']){const h=await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8');assert.ok(h.includes('/funnel.js?v='),f);}
  const sql=await readFile(new URL('../db/migrate-1.0.0.68.sql',import.meta.url),'utf8');for(const t of ['ieum_funnel_daily','ieum_funnel_seen','source text'])assert.ok(sql.includes(t),t);
});
