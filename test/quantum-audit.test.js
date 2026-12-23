import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {previewAddresses,previewView,SAMPLE_VIEW,normalizeLead,PREVIEW_MAX} from '../lib/quantum-audit.js';
import {buildReportPdf,fingerprintOf} from '../lib/quantum-report.js';

const pub=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');

test('기업 진단: 미리보기는 주소 10개까지, 형식이 틀린 주소는 따로 알려 준다',()=>{
  const r=previewAddresses('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa\nnot-an-address, 0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae');
  assert.equal(r.list.length,2);assert.deepEqual(r.invalid,['not-an-address']);
  const many=Array.from({length:PREVIEW_MAX+1},(_,i)=>`0x${(i+1).toString(16).padStart(40,'0')}`);
  assert.throws(()=>previewAddresses(many),e=>e.status===400&&/10개/.test(e.message));
});
test('기업 진단: 미리보기 결과는 위험 순으로 정렬하고 위험 잔액을 합친다',()=>{
  const v=previewView([{address:'a',risk:'low',balance:'1',unit:'BTC'},{address:'b',risk:'high',balance:'2',unit:'BTC'},{address:'c',risk:'high',balance:'3',unit:'BTC'},{address:'d',error:'x'}]);
  assert.equal(v.items[0].address,'c');assert.equal(v.counts.high,2);assert.equal(v.counts.error,1);assert.equal(v.atRisk['high:BTC'],5);
});
test('기업 진단: 상담 신청은 회사·이메일을 확인하고 길이를 자르며 IP는 해시로만 남긴다',()=>{
  assert.throws(()=>normalizeLead({company:'',email:'a@b.co'}),/회사/);
  assert.throws(()=>normalizeLead({company:'테스트',email:'nope'}),/이메일/);
  const l=normalizeLead({company:'가상회사\n',email:'Test@Example.COM',size:'11-100',message:'x'.repeat(3000)},{ip:'10.0.0.1'});
  assert.equal(l.email,'test@example.com');assert.equal(l.size,'11-100');assert.equal(l.message.length,2000);
  assert.match(l.ipHash,/^[0-9a-f]{32}$/);assert.ok(!l.ipHash.includes('10.0.0.1'));
  assert.equal(normalizeLead({company:'a',email:'a@b.co',size:'huge'}).size,'');
});
test('기업 진단: 샘플 보고서는 예시 데이터로 PDF를 만들고 예시라고 밝힌다',async()=>{
  assert.match(SAMPLE_VIEW.label,/예시/);assert.ok(SAMPLE_VIEW.items.every(i=>/example/i.test(i.address)));
  const pdf=await buildReportPdf({view:SAMPLE_VIEW,lang:'ko',fingerprint:fingerprintOf('sample'),cert:null,generatedAt:new Date(SAMPLE_VIEW.finishedAt)});
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
});
test('기업 진단: 페이지와 서버 경로가 연결돼 있고 무료 확인 페이지에서 링크한다',async()=>{
  const html=await pub('quantum-audit.html'),server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const id of ['qa-form','qa-addresses','qa-lead','qa-company','qa-email'])assert.match(html,new RegExp(`id="${id}"`));
  assert.match(html,/\/api\/quantum\/audit\/sample\.pdf/);assert.match(html,/<script src="\/i18n\.js\?v=\d+"><\/script>/);
  assert.match(server,/pathname==='\/quantum\/audit'\?'quantum-audit\.html'/);assert.match(server,/\/api\/quantum\/audit\//);
  assert.match(server,/'1\.0\.0\.95'[,\]]/);
  assert.match(await pub('quantum-check.html'),/href="\/quantum\/audit"/);
  const js=await pub('quantum-audit.js');assert.ok(!/innerHTML/.test(js));
});
