import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'ieum-policy-'));process.env.IEUM_MANAGER_ADMIN_STATE=join(dir,'admin-policy.json');process.env.IEUM_MANAGER_AUDIT_LOG=join(dir,'audit.jsonl');
const {loadPolicy,savePolicy,statePath}=await import('../lib/admin-policy.js?durable');
test('empty policy file does not crash and falls back to defaults',async()=>{
  await writeFile(statePath,'');const policy=await loadPolicy();assert.equal(policy.version,3);assert.deepEqual(policy.snsClaims,[]);
});
test('save keeps the previous good policy as .bak and a corrupt file falls back to it',async()=>{
  await writeFile(statePath,'{}');await savePolicy({rewardCampaigns:[{id:'a'}]});await savePolicy({rewardCampaigns:[{id:'b'}]});
  assert.equal(JSON.parse(await readFile(`${statePath}.bak`,'utf8')).rewardCampaigns[0].id,'a');
  await writeFile(statePath,'{"broken":');assert.equal((await loadPolicy()).rewardCampaigns[0].id,'a');
});
test('request errors are caught instead of exiting the process',async()=>{
  const source=await readFile(new URL('../server.js',import.meta.url),'utf8');assert.match(source,/handleRequest\(req,res\)\.catch\(/);
});
test('docker build context excludes secrets and the host control folder',async()=>{
  const ignore=await readFile(new URL('../.dockerignore',import.meta.url),'utf8');
  for(const entry of ['.env','control','node_modules'])assert.match(ignore,new RegExp(`^${entry.replace('.','\\.')}$`,'m'));
});
