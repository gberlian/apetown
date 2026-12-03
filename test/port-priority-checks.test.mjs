import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {CheckService,handleChecksApi} from '../board/src/checks.ts';
const origin='http://localhost:5195';
function setup(t,priority){
  const root=mkdtempSync(path.join(tmpdir(),'arpe-priority-')),dir=path.join(root,'sample');mkdirSync(dir);
  const goal=(id,check)=>`## ${id}. Goal ${id}\n- **Want:** Evidence.\n- **Check:** Proof.\n  check: ${check}\n- **Now:** New.\n- **Next:** Work.\n`;
  writeFileSync(path.join(dir,'GOALS.md'),'# Sample\n'+[1,2].map(i=>goal(i,`http GET ${origin}/slow 200`)).join('\n')+goal(3,`http GET ${origin}/fast 200`)+goal(4,'manual'));
  const service=new CheckService(root,path.join(root,'data'),Date.now,false,priority);
  t.after(()=>rmSync(root,{recursive:true,force:true}));return service;
}
test('owner run uses a separate permit, with one owner request at a time',async t=>{
  const service=setup(t,true);const original=globalThis.fetch;let releases=[];
  globalThis.fetch=async url=>String(url).endsWith('/slow')?new Promise(r=>releases.push(()=>r(new Response('ok')))):new Response('ok');
  t.after(()=>{globalThis.fetch=original;});
  const a=service.run('sample','1',true),b=service.run('sample','2',true);
  try {
    await new Promise(r=>setTimeout(r,0));assert.equal(releases.length,2);
    const url=new URL(origin+'/api/checks/run?ray=sample&goal=3');
    const result=await handleChecksApi(new Request(url,{method:'POST',headers:{origin}}),url,service);
    assert.equal(result.status,200);assert.equal((await result.json()).status,'pass');
  } finally {releases.forEach(r=>r());await Promise.all([a,b]);}
});
test('manual declarations and cross-origin requests remain rejected',async t=>{
  const service=setup(t,true),url=new URL(origin+'/api/checks/run?ray=sample&goal=4');
  const response=await handleChecksApi(new Request(url,{method:'POST',headers:{origin}}),url,service);assert.equal(response.status,409);
  const denied=await handleChecksApi(new Request(url,{method:'POST',headers:{origin:'https://example.invalid'}}),url,service);assert.equal(denied.status,403);
});
