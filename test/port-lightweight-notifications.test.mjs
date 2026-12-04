import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {notificationScript} from '../board/src/decision-notifications.ts';
import {handleSharedApi} from '../board/src/shared-api.ts';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
const pause=()=>new Promise(r=>setTimeout(r,0));
function browser(pathname = "/board/p/sample"){
  const calls=[], listeners={}, intervals=[];let state={'decision:sample:old':true,'task:sample:1':true}, broken=false;
  const make=tag=>({tag,children:[],textContent:'',append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},setAttribute(){},addEventListener(){},querySelector(){return null;}});
  const header=make('header');const document={head:make('head'),visibilityState:'visible',querySelector:()=>header,createElement:make,addEventListener:(k,f)=>listeners[k]=f};
  const localStorage={getItem:()=>JSON.stringify(state),setItem:(_k,v)=>state=JSON.parse(v)};
  const fetch=async url=>{calls.push(url);if(broken)throw Error('offline');return {ok:true,json:async()=>({decisionInbox:[{ray:'sample',id:'new',state:'pending',decision:{title:'Question'}},{ray:'hidden',id:'bad',state:'pending',decision:{title:'Hidden'}} ]})};};
  const window={addEventListener(){}};runInNewContext(notificationScript(true),{window,document,location:{pathname},localStorage,fetch,setInterval:f=>intervals.push(f)});
  return {calls,header,intervals,storage:()=>state,break:()=>broken=true};
}
function text(n){return [n.textContent,...n.children.map(text)].join(' ');}
test('workspace has no project notification inbox', async () => {
  const b = browser('/board');
  await pause();
  assert.deepEqual(b.calls, []);
  assert.equal(b.header.children.length, 0);
});
test('project bell loads only pending decisions from the current project', async () => {
  const b = browser();
  await pause();
  assert.deepEqual(b.calls, ['/api/board/project/sample']);
  assert.match(text(b.header), /Question/);
  assert.doesNotMatch(text(b.header), /Hidden/);
  assert.equal(b.intervals.length, 1);
  b.break();
  b.intervals[0]();
  await pause();
  assert.match(text(b.header), /Decisions unavailable/);
});
test('waiting route is GET-only, opt-out restores prior route behavior, hidden folders excluded',async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'arpe-waiting-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const name of ['sample','hidden']){mkdirSync(path.join(root,name,'.board'),{recursive:true});writeFileSync(path.join(root,name,'GOALS.md'),'# Sample');}
  writeFileSync(path.join(root,'hidden','.board','hidden'),'');
  const url='http://localhost:5195/api/board/shared/waiting';const config={raysRoot:root,features:{lightweightNotifications:true}};
  assert.deepEqual(await (await handleSharedApi(new Request(url),config)).json(),{projects:['sample']});
  assert.equal((await handleSharedApi(new Request(url,{method:'POST'}),config)).status,405);
  assert.equal((await handleSharedApi(new Request(url),{raysRoot:root})).status,404);
});
