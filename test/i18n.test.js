import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import vm from 'node:vm';

const pub=f=>new URL(`../public/${f}`,import.meta.url);
const LANGS=['en','ja','zh','ru'];
async function dict(lang){const context={window:{}};vm.runInNewContext(await readFile(pub(`i18n/${lang}.js`),'utf8'),context);return context.window.IEUM_I18N;}
const marks=s=>[(s.match(/\{n\}/g)||[]).length,(s.match(/\{s\}/g)||[]).length,(s.match(/⟦[A-J]⟧/g)||[]).sort().join('')];

test('다국어: 네 언어 사전의 키가 같고 자리표 수가 맞으며 값에 한글이 없다',async()=>{
  const dicts=Object.fromEntries(await Promise.all(LANGS.map(async l=>[l,await dict(l)])));
  const keys=Object.keys(dicts.en).sort();assert.ok(keys.length>1000);
  for(const l of LANGS){
    assert.deepEqual(Object.keys(dicts[l]).sort(),keys,l);
    for(const k of keys){const v=dicts[l][k];assert.ok(v&&!/[가-힣]/.test(v),`${l}: ${k}`);assert.deepEqual(marks(v),marks(k),`${l} 자리표: ${k}`);}
  }
});

test('다국어: 공개 페이지는 모두 i18n.js를 싣고, 언어 다섯 개(ko·en·ja·zh·ru)를 고른다',async()=>{
  const admin=/admin|incidents|peers|voucher-print/;
  for(const f of (await readdir(pub(''))).filter(f=>f.endsWith('.html')&&!admin.test(f)))assert.match(await readFile(pub(f),'utf8'),/<script src="\/i18n\.js\?v=\d+"><\/script>/,f);
  const js=await readFile(pub('i18n.js'),'utf8');
  for(const [code,name] of [['ko','한국어'],['en','English'],['ja','日本語'],['zh','中文'],['ru','Русский']])assert.ok(js.includes(`['${code}','${name}'`),code);
  // 번역은 글자로만 넣습니다(사전 값이 HTML로 해석되지 않게).
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(js));
  assert.ok(await readFile(pub('i18n/i18n.css'),'utf8'));
});

test('다국어: 백서는 한국어가 아니면 영어판, 양자 안내는 ja·zh는 언어별 페이지, ru는 영어판으로',async()=>{
  assert.match(await readFile(pub('whitepaper.js'),'utf8'),/site==='ko'\?'ko':'en'/);
  const src=await readFile(pub('i18n.js'),'utf8');
  assert.match(src,/location\.pathname==='\/quantum'\)\{location\.replace\(qPath\(language\)\)/);
  const qPath=eval(src.match(/const qPath=([^;]+);/)[1]);
  assert.deepEqual(['ko','en','ja','zh','ru'].map(qPath),['/quantum','/en/quantum','/ja/quantum','/zh/quantum','/en/quantum']);
});
