import { listTasks, taskDetail, listWorkers, taskDir } from './tasks.ts';
import { readProgress } from './executor.ts';
import { artifactResponse } from '../project-arpe.ts';
export function handleTasksApi(req:Request,root:string,home?:string):Response|null {
 const url=new URL(req.url),p=url.pathname;const m=/^\/api\/rays\/([\w-]+)\/tasks(?:\/([^/]+))?(?:\/(file|progress))?$/.exec(p);
 if(p!=='/api/workers'&&!m)return null;
 const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
 if(req.method!=='GET')return json({error:'method not allowed'},405);
 try{if(p==='/api/workers')return json({workers:listWorkers(home)});const [,ray,id,file]=m!;if(!id)return json({tasks:listTasks(root,ray!)});
 // The running card polls this every 1-2 s: progress lines after a byte offset, plus the task's current state.
 if(file==='progress'){const from=Number(url.searchParams.get('after')??url.searchParams.get('from'))||0;const detail=taskDetail(root,ray!,id);return json({...readProgress(taskDir(root,ray!,id),from),task:detail.task,attempts:detail.attempts.map(a=>({n:a.n,at:a.at,replyAt:a.replyAt,validation:a.validation,log:a.log}))})}
 const detail=taskDetail(root,ray!,id);if(file){const n=Number(url.searchParams.get('attempt')),rel=url.searchParams.get('path')||'';if(!detail.attempts.find(a=>a.n===n)?.files.includes(rel))return json({error:'not found'},404);return artifactResponse(root,ray!,`.board/tasks/${id}/output/${n}/files/${rel}`)}return json(detail)}catch{return json({error:'task not found'},404)}
}
