import { spawn, spawnSync } from 'node:child_process';
import { closeSync, openSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { installDir, url, type Settings } from './config.ts';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function health(s:Settings):Promise<'owned'|'other'|'down'> {
  try {const r=await fetch(`${url(s)}/health`,{headers:{authorization:`Bearer ${s.token}`},signal:AbortSignal.timeout(3000)});return r.ok && (await r.json()).owned===true?'owned':'other';}catch{return 'down';}
}
/** The board's process id, kept next to its log: a board that does not answer (busy machine, hung) is still stopped. */
const pidFile=()=>path.join(installDir(),'board.pid');
const alive=(pid:number)=>{if(!(pid>0))return false;try{process.kill(pid,0);return true;}catch(e:any){return e?.code==='EPERM';}};
function killPid(pid:number){
  if(!alive(pid))return;
  if(process.platform==='win32')spawnSync('taskkill',['/PID',String(pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
  else{try{process.kill(-pid,'SIGKILL');}catch{try{process.kill(pid,'SIGKILL');}catch{}}}
}
function recordedPid():number{try{return Number(readFileSync(pidFile(),'utf8').trim())||0;}catch{return 0;}}
/** Kills the recorded board (and its children) when it is still alive; used when shutdown over HTTP did not work. */
async function killRecorded(){const pid=recordedPid();if(pid){killPid(pid);for(let i=0;i<50&&alive(pid);i++)await delay(100);}rmSync(pidFile(),{force:true});}
export async function startBoard(s:Settings) {
  const state=await health(s); if(state==='owned') return;
  if(state==='other') throw new Error(`Port ${s.port} already belongs to another service`);
  const dir=installDir();mkdirSync(dir,{recursive:true});
  await killRecorded(); // a board from an earlier start that never answered
  const fd=openSync(path.join(dir,'board.log'),'a');
  let failure:Error|undefined, pid=0;
  try {
    const child=spawn(s.runtime,[...s.runtimeArgs,path.join(dir,'board','src','server.ts')],{cwd:dir,detached:true,windowsHide:true,stdio:['ignore',fd,fd]});
    child.on('error',e=>{failure=e;});child.unref();pid=child.pid??0;
    if(pid)writeFileSync(pidFile(),`${pid}
`);
  } finally{closeSync(fd);}
  for(const until=Date.now()+30_000;Date.now()<until;){if(failure) break;const h=await health(s);if(h==='owned')return;if(h==='other'){failure=new Error('Port is in use');break;}await delay(100);}
  // A board that did not come up must not stay behind (it kept running on every failed start before 2 Dec).
  await killRecorded();
  throw failure??new Error(`Board did not start; see ${path.join(dir,'board.log')}`);
}
export async function stopBoard(s:Settings) {
  const state=await health(s);
  if(state==='owned'){
    try{const r=await fetch(`${url(s)}/shutdown`,{method:'POST',headers:{authorization:`Bearer ${s.token}`},signal:AbortSignal.timeout(5000)});
      if(r.ok)for(const until=Date.now()+10_000;Date.now()<until;){if(await health(s)==='down')break;await delay(100);}}catch{}
  }
  // Not answering is not stopped: whatever the recorded board still runs goes now.
  await killRecorded();
  if(state==='owned'&&await health(s)!=='down')throw new Error('Board did not shut down');
}
