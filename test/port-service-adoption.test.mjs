import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {ServiceManager,writeSpec,readState,logTail,logFile,portOwner,portListening} from '../board/src/services.ts';
import {LOOPBACK} from '../board/src/project-port.ts';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<150;i++){if(fn())return;await delay(30);}assert.fail('condition not reached');}
function setup(t,probe,owner,features={}){
  const root=mkdtempSync(path.join(tmpdir(),'arpe-adopt-')),dir=path.join(root,'sample');mkdirSync(dir);
  writeSpec(dir,{name:'app',command:'exit 1'});
  const manager=new ServiceManager(root,{serializedServices:true,adoptServiceOnExit:true,baseBackoffMs:70,maxBackoffMs:100,probe,owner,...features});
  t.after(async()=>{manager.close();await delay(150);rmSync(root,{recursive:true,force:true});});return {manager,dir};
}
test('retry adopts a live listener after a real address collision instead of spawning a duplicate',async t=>{
  const listener=spawn(process.execPath,['-e',`require('node:net').createServer().listen(0,${JSON.stringify(LOOPBACK)},function(){console.log(this.address().port)})`],{stdio:['ignore','pipe','ignore']});
  t.after(()=>listener.kill());const [chunk]=await once(listener.stdout,'data');const port=Number(String(chunk).trim());assert.ok(port>0);
  let probes=0;
  // The first probe misses the listener, simulating a race. All retries use a real TCP probe.
  const {manager,dir}=setup(t,async p=>++probes>1&&await portListening(p),async()=>listener.pid);
  writeFileSync(path.join(dir,'server.cjs'),`require('node:net').createServer().listen(Number(process.env.PORT),${JSON.stringify(LOOPBACK)})`);
  writeSpec(dir,{name:'app',command:`"${process.execPath}" server.cjs`,env:{PORT:String(port)}});
  await manager.sync('sample');await until(()=>readState(dir,'app')?.pid===listener.pid);
  assert.equal(readState(dir,'app').status,'running');
  const log=logTail(logFile(dir,'app'),100).join('\n');assert.match(log,/EADDRINUSE/);assert.match(log,/adopted/);
  assert.equal(log.split('\n').filter(l=>l.includes(' start: ')).length,1);
  // Exercise the real platform lookup when its system utility is available.
  const available=process.platform==='win32'||spawnSync('lsof',['-v'],{stdio:'ignore'}).status===0||process.platform==='linux'&&spawnSync('ss',['-V'],{stdio:'ignore'}).status===0;
  if(available)assert.equal(await portOwner(port),listener.pid);
});
test('unidentified listener never becomes a service; retries retain backoff and count',async t=>{
  const {manager,dir}=setup(t,async()=>true,async()=>null);
  await manager.sync('sample');await until(()=>readState(dir,'app')?.restarts>=1);
  assert.doesNotMatch(logTail(logFile(dir,'app')).join('\n'),/adopted/);
});
test('exit adoption opt-out keeps serialized retries but does not probe during retry',async t=>{
  let probes=0;
  const {manager,dir}=setup(t,async()=>{probes++;return false;},async()=>null,{adoptServiceOnExit:false});
  await manager.sync('sample');await until(()=>readState(dir,'app')?.restarts>=1);assert.equal(probes,1);
});
