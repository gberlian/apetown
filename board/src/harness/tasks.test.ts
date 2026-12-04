import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createTask,readTask,listTasks,updateTask,taskDir,handoffText} from './tasks.ts';
import {Confined,executeTool} from './tool-execution.ts';
import {handleTasksApi} from './tasks-api.ts';
const plan={title:'Build widget',role:'coder',card:'Build widget',message:'Create widget',files:[],validate:'process.exit(0)'};
function setup(t:any){const root=fs.mkdtempSync(path.join(tmpdir(),'board-task-'));fs.mkdirSync(path.join(root,'alpha'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root}
function done(root:string){const task=createTask(root,'alpha',plan);const id=task.id;updateTask(root,'alpha',id,{status:'running'});updateTask(root,'alpha',id,{status:'validating',attempts:[{at:'now',sent:'now',validation:{exit:0,ms:1}}]});updateTask(root,'alpha',id,{status:'done'});const dir=taskDir(root,'alpha',id);fs.mkdirSync(path.join(dir,'output/1/files'),{recursive:true});fs.writeFileSync(path.join(dir,'output/1/files/widget.txt'),'new\n');fs.writeFileSync(path.join(dir,'output/1/reply.md'),'Finished widget');return task}
test('task transitions and disk contract',t=>{const root=setup(t);const task=createTask(root,'alpha',plan);assert.match(task.id,/^\d{8}-\d{4}-build-widget$/);assert.equal(listTasks(root,'alpha').length,1);assert.equal(fs.readFileSync(path.join(taskDir(root,'alpha',task.id),'input.md'),'utf8'),plan.message);assert.throws(()=>updateTask(root,'alpha',task.id,{status:'done'}),/invalid transition/);for(const status of ['running','validating','fixing','validating','done','applied'] as const)updateTask(root,'alpha',task.id,{status});assert.equal(readTask(root,'alpha',task.id).status,'applied')});
test('plan_task refuses missing validation and unknown role',async t=>{const root=setup(t),c=new Confined(root,'alpha');const call=(args:any)=>executeTool(c,{id:'1',name:'plan_task',args} as any);assert.equal((await call({...plan,validate:'process.exit(1)'})).isError,true,'a task needs a matching card');fs.writeFileSync(path.join(root,'alpha','GOALS.md'),'# Alpha\n\n## 1. Widget\n- **Result:** A widget exists\n- **Plan:**\n  - [ ] Build widget\n- **Check:** A widget exists\n- **Now:** Waiting\n');assert.equal((await call({...plan,validate:''})).isError,true);assert.equal((await call({...plan,role:'nobody'})).isError,true);assert.equal((await call(plan)).isError,true,'a check that passes before any work is refused');assert.equal((await call({...plan,validate:'process.exit(2)'})).isError,true,'a broken validator is refused');assert.equal((await call({...plan,validate:'process.exit(1)'})).isError,undefined);assert.equal(listTasks(root,'alpha').length,1)});
test('apply_task includes new files in diff, updates status and enriches handoff',async t=>{const root=setup(t),task=done(root);assert.match(handoffText(root,'alpha',task.id),/Finished widget[\s\S]*widget.txt/);const r=await executeTool(new Confined(root,'alpha'),{id:'1',name:'apply_task',args:{id:task.id}} as any);assert.equal(r.isError,undefined,r.content);assert.equal(readTask(root,'alpha',task.id).status,'applied');assert.match(fs.readFileSync(path.join(taskDir(root,'alpha',task.id),'diff.patch'),'utf8'),/\+new/);assert.equal(fs.readFileSync(path.join(root,'alpha/widget.txt'),'utf8'),'new\n')});
test('tasks and workers API',async t=>{const root=setup(t),task=done(root);fs.mkdirSync(path.join(root,'.board-workers'));fs.writeFileSync(path.join(root,'.board-workers/w.json'),JSON.stringify({worker:'w',roles:['coder'],task:task.id,status:'running',at:new Date().toISOString(),done:2,failed:1}));const get=(p:string)=>handleTasksApi(new Request('http://localhost'+p),root,root)!;assert.equal((await get('/api/rays/alpha/tasks').json()).tasks[0].id,task.id);assert.equal((await get('/api/workers').json()).workers[0].worker,'w');assert.equal((await get('/api/rays/alpha/tasks/'+task.id).json()).attempts[0].reply,'Finished widget');assert.equal(await get('/api/rays/alpha/tasks/'+task.id+'/file?attempt=1&path=widget.txt').text(),'new\n')});


test('manual validation records regressions and recovery without consuming attempts', async t => {
  const { recheckTask } = await import('./executor.ts');
  const root = setup(t), task = done(root);
  const failed = await recheckTask(root, 'alpha', task.id, async () => ({ exit: 1, ms: 1, output: 'regression' }));
  assert.equal(failed.exit, 1);
  assert.equal(readTask(root, 'alpha', task.id).recheck?.output, 'regression');
  const passed = await recheckTask(root, 'alpha', task.id, async () => ({ exit: 0, ms: 1, output: 'fixed' }));
  assert.equal(passed.exit, 0);
  const after = readTask(root, 'alpha', task.id);
  assert.equal(after.attempts.length, 1);
  assert.equal(after.status, 'done');
  assert.equal(after.recheck?.exit, 0);
});
