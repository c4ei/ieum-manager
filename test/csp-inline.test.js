import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';

// CSP가 style-src 'self' 라 인라인 style 은 브라우저가 무시합니다(모바일 넘침의 원인이었음). 공개 페이지에는 쓰지 않습니다.
test('public pages and scripts use no inline styles',async()=>{
  const dir=new URL('../public/',import.meta.url),bad=[];
  for(const f of await readdir(dir)){
    if(/admin|incidents|peers/.test(f))continue;
    if(f.endsWith('.html')){const s=await readFile(new URL(f,dir),'utf8');if(/<style[\s>]|\sstyle="/.test(s))bad.push(f);}
    if(f.endsWith('.js')&&!f.includes('.min.')){const s=await readFile(new URL(f,dir),'utf8');if(/<[a-z][^>]*\sstyle=["$]/i.test(s))bad.push(f);}
  }
  assert.deepEqual(bad,[]);
});
