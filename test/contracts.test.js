import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {signFields,MAX_FIELDS,mailAttachment,MAX_ATTACH_BYTES,completedMail,signatureImage,MAX_SIGN_IMAGE,buildManifest,manifestHash,maskEmail,tokenHash,vaultItems,inviteMail,CONTRACT_UNITS,CREATE_UNITS} from '../lib/contracts.js';
import {goRedirect} from '../lib/funnel.js';

test('서명 기록(manifest)은 순서·형식이 고정되고 이메일은 가린다',()=>{
  const c={public_id:'abcdefghijklmnop',title:'월세',doc_name:'a.pdf',doc_hash:'0x'+'1'.repeat(64)};
  const s=[{idx:1,name:'이세입',email:'tenant@example.com',signed_at:'2026-12-17T05:00:00Z'},{idx:0,is_creator:true,name:'김집주',signed_name:'김집주',email:'ll@example.com',signed_at:'2026-12-17T05:01:00Z'}];
  const m=buildManifest(c,s,'2026-12-17T05:01:00Z');
  assert.deepEqual(m.signers.map(x=>[x.name,x.role,x.email]),[['김집주','creator','ll*@example.com'],['이세입','signer','te****@example.com']]);
  assert.equal(manifestHash(m),manifestHash(buildManifest(c,[...s].reverse(),'2026-12-17T05:01:00Z')));
  assert.match(manifestHash(m),/^0x[0-9a-f]{64}$/);
  assert.equal(maskEmail('a@b.co'),'a*@b.co');assert.notEqual(tokenHash('x'),tokenHash('y'));
  assert.equal(CONTRACT_UNITS,20);assert.equal(CREATE_UNITS,18);
});

test('증거 항목 검사·서명 메일·짧은 링크',()=>{
  assert.throws(()=>vaultItems([]),/1~100/);assert.throws(()=>vaultItems([{hash:'0x12'}]),/지문/);
  assert.deepEqual(vaultItems([{hash:'0x'+'A'.repeat(64),label:'사진',takenAt:'bad'}])[0],{hash:'0x'+'a'.repeat(64),label:'사진',note:'',takenAt:null});
  const mail=inviteMail({contract:{title:'월세',doc_name:'a.pdf'},signer:{name:'이',email:'t@example.com'},token:'T'.repeat(43),origin:'https://iem.aah.name',creatorName:'김'});
  assert.ok(mail.text.includes('https://iem.aah.name/sign/'+'T'.repeat(43))&&mail.text.includes('공증인법'));
  assert.equal(goRedirect('/go/threads-1/contracts'),'/contracts?utm_source=threads-1');
});

test('계약·보관함 라우트와 페이지가 연결되어 있다',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.78'","contractAccountApi(req,res,account,tail)","contractPublicApi(req,res,url)","completeContract(r.contractId)","'contracts.html'","'sign.html'","'contract-cert.html'","'vault.html'","'vault-cert.html'"])assert.ok(server.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.78.sql',import.meta.url),'utf8');
  for(const s of ['ieum_contracts','ieum_contract_signers','token_hash text UNIQUE','ieum_vault_folders','ieum_vault_items'])assert.ok(sql.includes(s),s);
  for(const f of ['sign','contract-cert','vault-cert'])assert.match(await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8'),/noindex,nofollow/);
  for(const f of ['contracts','vault','sign','contract-cert','vault-cert'])assert.match(await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8'),/공증인법에 따른 공증/);
  const js=await readFile(new URL('../public/contract-common.js',import.meta.url),'utf8');assert.ok(js.includes("crypto.subtle.digest('SHA-256'"));
});

test('서명 그림은 작은 PNG만 받고 지문을 서명 기록에 남긴다',()=>{
  const png=Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),Buffer.alloc(80,7)]);
  const url='data:image/png;base64,'+png.toString('base64');
  const s=signatureImage(url,'seal');assert.equal(s.kind,'seal');assert.match(s.sha,/^0x[0-9a-f]{64}$/);
  assert.equal(signatureImage(url,'x').kind,'draw');
  assert.throws(()=>signatureImage('',''),/서명란/);
  assert.throws(()=>signatureImage('data:image/svg+xml;base64,PHN2Zz4=',''),/올바르지/);
  assert.throws(()=>signatureImage('data:image/png;base64,'+Buffer.alloc(80,1).toString('base64'),''),/올바르지/);
  assert.throws(()=>signatureImage('data:image/png;base64,'+'A'.repeat(MAX_SIGN_IMAGE),''),/올바르지/);
  const c={public_id:'abcdefghijklmnop',title:'월세',doc_name:'a.pdf',doc_hash:'0x'+'1'.repeat(64)};
  const m=buildManifest(c,[{idx:0,is_creator:true,name:'김집주',email:'ll@example.com',signed_at:'2026-12-17T05:01:00Z',sign_image:url,sign_kind:'draw'}],'2026-12-17T05:01:00Z');
  assert.equal(m.type,'ieum.contract.v2');assert.equal(m.signers[0].signature,s.sha);assert.equal(m.signers[0].mark,'draw');
});

test('메일 첨부는 지문이 같을 때만, 메일은 누를 수 있는 버튼과 함께',async()=>{
  const {createHash}=await import('node:crypto');
  const body=Buffer.from('계약서 내용'),hash='0x'+createHash('sha256').update(body).digest('hex');
  const a=mailAttachment({name:'a/b.txt',data:body.toString('base64')},hash);
  assert.equal(a.filename,'a_b.txt');assert.deepEqual(a.content,body);
  assert.equal(mailAttachment(null,hash),null);
  assert.throws(()=>mailAttachment({name:'x',data:body.toString('base64')},'0x'+'0'.repeat(64)),/지문과 달라요/);
  assert.throws(()=>mailAttachment({name:'x',data:'@@'},hash),/읽지 못했어요/);
  assert.equal(MAX_ATTACH_BYTES,10*1024*1024);
  const m=inviteMail({contract:{title:'월세 <계약>',doc_name:'a.txt'},signer:{name:'이세입',email:'t@example.com'},token:'T'.repeat(43),origin:'https://iem.aah.name',creatorName:'김집주',attachment:a});
  assert.equal(m.attachments.length,1);assert.match(m.html,/href="https:\/\/iem\.aah\.name\/sign\/T{43}"/);assert.match(m.html,/월세 &lt;계약&gt;/);assert.match(m.text,/첨부된 계약서/);
  const n=inviteMail({contract:{title:'x'},signer:{name:'a',email:'t@example.com'},token:'T'.repeat(43),origin:'https://iem.aah.name',creatorName:'b'});
  assert.equal(n.attachments,undefined);
  assert.match(completedMail({contract:{title:'x',public_id:'p'.repeat(16)},to:'t@example.com',origin:'https://iem.aah.name'}).html,/contract\/p{16}/);
});

test('서명 위치는 비율 자리만 받고 서명 기록에 함께 남는다',()=>{
  assert.deepEqual(signFields(null,1),[]);
  const f=signFields([{signer:1,page:1,x:.5,y:.8,w:.3,h:.1},{signer:0,page:0,x:.123456,y:.1,w:.2,h:.05}],1);
  assert.deepEqual(f.map(x=>[x.signer,x.page,x.x]),[[0,0,.1235],[1,1,.5]]);
  assert.throws(()=>signFields([{signer:2,page:0,x:0,y:0,w:.2,h:.05}],1),/사람/);
  assert.throws(()=>signFields([{signer:0,page:-1,x:0,y:0,w:.2,h:.05}],1),/쪽/);
  assert.throws(()=>signFields([{signer:0,page:0,x:.9,y:0,w:.2,h:.05}],1),/밖/);
  assert.throws(()=>signFields(Array(MAX_FIELDS+1).fill({signer:0,page:0,x:0,y:0,w:.2,h:.05}),1),/까지/);
  const c={public_id:'abcdefghijklmnop',title:'월세',doc_name:'a.pdf',doc_hash:'0x'+'1'.repeat(64),fields:f};
  const m=buildManifest(c,[{idx:0,is_creator:true,name:'김집주',email:'ll@example.com',signed_at:'2026-12-17T05:01:00Z'}],'2026-12-17T05:01:00Z');
  assert.equal(m.type,'ieum.contract.v2');assert.deepEqual(m.fields,f);
});
