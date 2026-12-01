import { listTasks, taskDetail, listWorkers } from './tasks.ts';
import { artifactResponse } from '../project-arpe.ts';
export function handleTasksApi(req:Request,root:string,home?:string):Response|null {
 const url=new URL(req.url),p=url.pathname;const m=/^\/api\/rays\/([\w-]+)\/tasks(?:\/([^/]+))?(?:\/(file))?$/.exec(p);
 if(p!=='/api/workers'&&!m)return null;
 const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
 if(req.method!=='GET')return json({error:'method not allowed'},405);
 try{if(p==='/api/workers')return json({workers:listWorkers(home)});const [,ray,id,file]=m!;if(!id)return json({tasks:listTasks(root,ray!)});const detail=taskDetail(root,ray!,id);if(file){const n=Number(url.searchParams.get('attempt')),rel=url.searchParams.get('path')||'';if(!detail.attempts.find(a=>a.n===n)?.files.includes(rel))return json({error:'not found'},404);return artifactResponse(root,ray!,`.board/tasks/${id}/output/${n}/files/${rel}`)}return json(detail)}catch{return json({error:'task not found'},404)}
}
