/** Shared disk protocol. Workers own attempts/claims; the harness owns planning and application. */
import * as fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { projectDirs } from '../repos-tab.ts';
export type Status = 'planned'|'running'|'validating'|'fixing'|'done'|'applied'|'failed';
export type Attachment = string | {repo:string; ref:string};
export type Task = {id:string; title:string; role:string; card:string; status:Status; createdAt:string; worker?:string; conversation?:string; attempts:{at:string; sent:string; replyAt?:string; validation?:{exit:number;ms:number}}[]; doneAt?:string; appliedAt?:string; maxAttempts:3};
export type Plan = {title:string; role:string; card:string; message:string; files:Attachment[]; validate:string};
const transitions: Record<Status,Status[]> = {planned:['running'],running:['validating'],validating:['fixing','done','failed'],fixing:['validating'],done:['applied'],applied:[],failed:[]};
const read = (f:string) => fs.readFileSync(f,'utf8');
const optional = (f:string) => {try{return read(f)}catch{return ''}};
export function atomicWrite(f:string, text:string) {const tmp=f+'.'+randomUUID()+'.tmp'; try {fs.writeFileSync(tmp,text,{flag:'wx'});fs.renameSync(tmp,f)}finally{fs.rmSync(tmp,{force:true})}}
function json(f:string, value:unknown){atomicWrite(f,JSON.stringify(value,null,2)+'\n')}
function rootFor(root:string,ray:string){if(!/^[\w-]+$/.test(ray))throw Error('bad project name');return path.join(root,ray)}
export function taskDir(root:string,ray:string,id:string){if(!/^\d{8}-\d{4}-[a-z0-9][a-z0-9-]*$/.test(id))throw Error('bad task id');return path.join(rootFor(root,ray),'.board','tasks',id)}
export function readTask(root:string,ray:string,id:string):Task {const t=JSON.parse(read(path.join(taskDir(root,ray,id),'task.json')));if(t.id!==id||!Object.hasOwn(transitions,t.status))throw Error('invalid task');return t}
export function listTasks(root:string,ray:string):Task[]{const dir=path.join(rootFor(root,ray),'.board','tasks');try{return fs.readdirSync(dir).sort().reverse().flatMap(id=>{try{return [readTask(root,ray,id)]}catch{return []}})}catch{return []}}
export function updateTask(root:string,ray:string,id:string,patch:Partial<Omit<Task,'id'|'createdAt'|'maxAttempts'>>):Task {const t=readTask(root,ray,id);if(patch.status&&patch.status!==t.status&&!transitions[t.status].includes(patch.status))throw Error(`invalid transition ${t.status} -> ${patch.status}`);const next={...t,...patch};if(next.status==='failed'&&next.attempts.length<next.maxAttempts)throw Error('attempts remain');if(next.status==='done')next.doneAt??=new Date().toISOString();if(next.status==='applied')next.appliedAt??=new Date().toISOString();json(path.join(taskDir(root,ray,id),'task.json'),next);return next}
function relative(p:string){return !!p&&!path.isAbsolute(p)&&!p.includes('\\')&&!p.split('/').some(x=>!x||x==='.'||x==='..'||x.toLowerCase()==='.git'||x.includes(':')||x.includes('\0'))}
function repoFor(root:string,ray:string,repo:string){const dirs=projectDirs(root,ray);const matches=dirs.filter(d=>d===repo||path.basename(d)===repo);if(matches.length!==1)throw Error('unknown or ambiguous repo: '+repo);return matches[0]!}
export function createTask(root:string,ray:string,plan:Plan,now=new Date()):Task {
 if(typeof plan.validate!=='string'||!plan.validate.trim())throw Error('validation script required');
 for(const key of ['title','role','card','message'] as const)if(typeof plan[key]!=='string'||!plan[key].trim())throw Error(key+' required');
 const project=rootFor(root,ray);const rolesFile=path.join(project,'.board','roles.json');const roles=fs.existsSync(rolesFile)?JSON.parse(read(rolesFile)):{coder:['chatgpt'],research:['chatgpt'],review:['chatgpt']};
 if(!Object.hasOwn(roles,plan.role)||!Array.isArray(roles[plan.role])||!roles[plan.role].length)throw Error('unknown or unassigned role: '+plan.role);
 if(!Array.isArray(plan.files))throw Error('files must be an array');for(const f of plan.files){if(typeof f==='string'){if(!relative(f))throw Error('invalid attachment path')}else if(f&&typeof f.repo==='string'&&typeof f.ref==='string'&&f.ref.trim()){repoFor(root,ray,f.repo)}else throw Error('invalid attachment')}
 const stamp=now.toISOString().slice(0,16).replace(/-/g,'').replace('T','-').replace(':','');const slug=plan.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'task';
 const base=path.join(project,'.board','tasks');fs.mkdirSync(base,{recursive:true});let id=stamp+'-'+slug;while(fs.existsSync(taskDir(root,ray,id)))id=stamp+'-'+slug+'-'+randomUUID().slice(0,8);
 const dir=taskDir(root,ray,id), temp=fs.mkdtempSync(path.join(base,'.planning-'));const t:Task={id,title:plan.title,role:plan.role,card:plan.card,status:'planned',createdAt:now.toISOString(),attempts:[],maxAttempts:3};
 try{atomicWrite(path.join(temp,'input.md'),plan.message);json(path.join(temp,'files.json'),plan.files);atomicWrite(path.join(temp,'validate.ts'),plan.validate);json(path.join(temp,'task.json'),t);fs.renameSync(temp,dir)}finally{fs.rmSync(temp,{recursive:true,force:true})}return t;
}
export function outputFiles(dir:string):string[]{const out:string[]=[];function walk(d:string,prefix:string){if(!fs.existsSync(d))return; if(fs.lstatSync(d).isSymbolicLink())throw Error('symlink output refused');for(const e of fs.readdirSync(d,{withFileTypes:true})){const rel=prefix+e.name;if(!relative(rel))throw Error('unsafe output path');if(e.isDirectory())walk(path.join(d,e.name),rel+'/');else if(e.isFile())out.push(rel);else throw Error('non-regular output refused')}}walk(dir,'');return out.sort()}
export function taskDetail(root:string,ray:string,id:string){const task=readTask(root,ray,id),dir=taskDir(root,ray,id);return {task,input:optional(path.join(dir,'input.md')),files:JSON.parse(optional(path.join(dir,'files.json'))||'[]'),validate:optional(path.join(dir,'validate.ts')),attempts:task.attempts.map((a,i)=>{const n=i+1;return {...a,n,reply:optional(path.join(dir,'output',String(n),'reply.md')),log:optional(path.join(dir,'validation',n+'.log')),files:outputFiles(path.join(dir,'output',String(n),'files'))}}),diff:optional(path.join(dir,'diff.patch'))}}
export function handoffText(root:string,ray:string,id:string){const d=taskDetail(root,ray,id);if(d.task.status!=='done')return '';const last=d.attempts.at(-1);return `Task ${id}: ${d.task.title} is done. Use apply_task to apply the passing output.\n${last?.reply??''}\nOutput files:\n${last?.files.join('\n')??''}`}
function git(dir:string,args:string[]){const r=spawnSync('git',['-C',dir,...args],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024});if(r.status!==0)throw Error(r.stderr||r.error?.message||'git failed');return r.stdout}
function safeTarget(base:string,rel:string){if(!relative(rel)||rel.split('/')[0]==='.board')throw Error('unsafe destination');let current=base;for(const part of rel.split('/')){current=path.join(current,part);if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('symlink destination refused')}return current}
export function applyTask(root:string,ray:string,id:string):Task {
 const t=readTask(root,ray,id);if(t.status!=='done')throw Error('task must be done');const dir=taskDir(root,ray,id);const last=t.attempts.length;if(!last||t.attempts[last-1]?.validation?.exit!==0)throw Error('no passing attempt');
 const source=path.join(dir,'output',String(last),'files'), files=outputFiles(source);const attachments:Attachment[]=JSON.parse(read(path.join(dir,'files.json')));const repos=attachments.filter((a):a is {repo:string;ref:string}=>typeof a!=='string');if(repos.length>1)throw Error('ambiguous output: multiple repo targets');
 let target=rootFor(root,ray);let worktree=false; if(repos.length){const repo=repoFor(root,ray,repos[0]!.repo);target=path.join(dir,'worktree');if(fs.existsSync(target))throw Error('worktree already exists; inspect previous application');git(repo,['worktree','add','-b','task/'+id,target,repos[0]!.ref]);worktree=true}
 // Snapshot only the returned paths in an isolated temporary Git index, preserving the real index and unrelated edits.
 const scratch=fs.mkdtempSync(path.join(dir,'.apply-'));const saved=new Map<string,Buffer|null>();
 try{git(scratch,['init','-q']);for(const rel of files){const dest=safeTarget(target,rel);const before=fs.existsSync(dest)?fs.readFileSync(dest):null;saved.set(rel,before);if(before){const f=path.join(scratch,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,before)}}git(scratch,['add','-A']);git(scratch,['-c','user.name=Board','-c','user.email=board@local','commit','--allow-empty','-qm','before']);
 for(const rel of files){const bytes=fs.readFileSync(path.join(source,rel));for(const base of [target,scratch]){const dest=safeTarget(base,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes)}}
 const pkg=JSON.parse(optional(path.join(target,'package.json'))||'{}');if(pkg.scripts?.test){const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('JSX_AI_')));const r=spawnSync('npm',['test'],{cwd:target,encoding:'utf8',timeout:120000,env,shell:process.platform==='win32'});if(r.status!==0)throw Error('project tests failed: '+(r.stdout||'')+(r.stderr||'')+(r.error?.message||''))}
 git(scratch,['add','-A']);const diff=git(scratch,['diff','--cached','--binary','HEAD']);atomicWrite(path.join(dir,'diff.patch'),diff);return updateTask(root,ray,id,{status:'applied'});
 }catch(e){for(const [rel,before] of saved){const dest=safeTarget(target,rel);if(before===null)fs.rmSync(dest,{force:true});else fs.writeFileSync(dest,before)}throw e}finally{fs.rmSync(scratch,{recursive:true,force:true})}
}
export function listWorkers(home=homedir(),now=Date.now()){const dir=path.join(home,'.board-workers');try{return fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().flatMap(f=>{try{const w=JSON.parse(read(path.join(dir,f)));if(typeof w.worker!=='string'||!Array.isArray(w.roles)||!Number.isFinite(Date.parse(w.at)))return [];return [{worker:w.worker,roles:w.roles,task:w.task,status:w.status,at:w.at,done:w.done,failed:w.failed,ageMs:Math.max(0,now-Date.parse(w.at))}]}catch{return []}})}catch{return []}}
