import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import opentype from 'opentype.js';
import {CARD_LANGS,CARD_RISKS,TEXT,shareCardSvg} from '../lib/share-card.js';
import {goRedirect} from '../lib/funnel.js';
import {shareMeta} from '../lib/quantum-check.js';

const font=async w=>{const b=await readFile(new URL(`../node_modules/@expo-google-fonts/noto-sans-kr/${w}/NotoSansKR_${w}.ttf`,import.meta.url));return opentype.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};

test('공유 카드 16장은 모두 그려지고, 쓰는 글자가 글꼴에 다 있다',async()=>{
  const fonts={regular:await font('400Regular'),bold:await font('700Bold')};
  for(const risk of CARD_RISKS)for(const lang of CARD_LANGS){
    const svg=shareCardSvg({risk,lang,fonts});assert.match(svg,/^<svg [^>]*width="1200" height="630"/);assert.ok(!svg.includes('NaN'),risk+lang);
  }
  const strings=Object.values(TEXT).flatMap(t=>[t.brand,t.head,t.sub,t.cta,t.url,...Object.values(t.risk)]);
  assert.deepEqual([...new Set(strings.join(''))].filter(c=>c.trim()&&fonts.bold.charToGlyph(c).index===0&&fonts.regular.charToGlyph(c).index===0),[]);
  assert.equal(shareCardSvg({risk:'bad',lang:'ko',fonts}),null);
});

test('짧은 링크는 확인 화면으로 갈 때만 위험도(r)를 넘긴다',()=>{
  const p=s=>new URLSearchParams(s);
  assert.equal(goRedirect('/go/threads-q1/check',p('r=high')),'/quantum/check?utm_source=threads-q1&r=high');
  assert.equal(goRedirect('/go/threads-q1/ja-check',p('r=NONE')),'/ja/quantum/check?utm_source=threads-q1&r=none');
  assert.equal(goRedirect('/go/threads-q1/api',p('r=high')),'/proof/api?utm_source=threads-q1');
  assert.equal(goRedirect('/go/threads-q1',p('r=<x>')),'/quantum/check?utm_source=threads-q1');
  assert.equal(goRedirect('/go/threads'),'/quantum/check?utm_source=threads');
});

test('공유 링크는 미리보기 이미지를 위험도 카드로 바꾸고, 결과 화면에 Threads 공유가 있다',async()=>{
  const html=await readFile(new URL('../public/quantum-check.html',import.meta.url),'utf8');
  assert.match(shareMeta(html,'ko','high'),/og:image" content="https:\/\/iem\.aah\.name\/og\/quantum-high-ko\.png"/);
  assert.match(shareMeta(await readFile(new URL('../public/ja-quantum-check.html',import.meta.url),'utf8'),'ja','low'),/og\/quantum-low-ja\.png/);
  for(const f of ['quantum-check','en-quantum-check','ja-quantum-check','zh-quantum-check'])assert.match(await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8'),/id="qc-th"/);
  const js=await readFile(new URL('../public/quantum-check.js',import.meta.url),'utf8');
  assert.ok(js.includes('https://www.threads.net/intent/post?text=')&&js.includes("utm_source=share-${via}"));
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.ok(server.includes("url.pathname.startsWith('/og/quantum-')")&&server.includes('goRedirect(url.pathname,url.searchParams)'));
});
