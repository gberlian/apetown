import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {ServiceManager,writeSpec,readState,logTail,logFile} from '../board/src/services.ts';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function setup(t,options={}) {
  const root=mkdtempSync(path.join(tmpdir(),'arpe-sync-')), dir=path.join(root,'sample');
  mkdirSync(path.join(dir,'.board'),{recursive:true});
  writeSpec(dir,{name:'app',command:`"${process.execPath}" -e "setTimeout(()=>{}, 500)"`});
  const manager=new ServiceManager(root,{serializedServices:true,adoptServiceOnExit:true,baseBackoffMs:5000,...options});
  t.after(async()=>{manager.close();await delay(700);rmSync(root,{recursive:true,force:true});});
  return {dir,manager};
}
test('simultaneous syncs share one queued pass and launch only once', async t=>{
  let release,probes=0;
  const {dir,manager}=setup(t,{probe:()=>{probes++;return new Promise(r=>release=r);}});
  const first=manager.sync('sample'), second=manager.sync('sample'), third=manager.sync('sample');
  assert.equal(second,third);assert.equal(probes,1);
  release(false);await Promise.all([first,second,third]);
  assert.equal(probes,1);assert.ok(readState(dir,'app').pid);
  assert.equal(logTail(logFile(dir,'app')).filter(x=>x.includes(' start: ')).length,1);
});
test('a failed sync does not poison the queue; stop during a probe prevents a launch',async t=>{
  let release;
  const {dir,manager}=setup(t,{probe:()=>new Promise(r=>release=r)});
  writeFileSync(path.join(dir,'.board','services.json'),'{');
  await assert.rejects(manager.sync('sample'));
  writeFileSync(path.join(dir,'.board','services.json'),JSON.stringify([{name:'app',command:'exit 1'}]));
  const sync=manager.sync('sample');await manager.stop('sample','app');release(false);await sync;
  assert.equal(readState(dir,'app').wanted,'down');assert.equal(readState(dir,'app').pid,null);
  assert.equal(logTail(logFile(dir,'app')).filter(x=>x.includes(' start: ')).length,0);
});
