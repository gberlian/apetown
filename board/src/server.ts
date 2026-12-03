#!/usr/bin/env bun
import { createServer } from 'node:http';
import path from 'node:path';
import { Companies, ownerRequest } from './companies.ts';
import { StatsCache } from './stats.ts';
import { sendNote } from './ray-note.ts';
import { sessionUsage } from './session-usage.ts';
import { chatFor } from './chat-export.ts';
import { DecisionService, handleDecisionsApi, MAX_JSON_BYTES } from './decisions.ts';
import { CheckService, handleChecksApi } from './checks.ts';
import { handleProjects } from './projects-api.ts';
import { loadConfig } from './config.ts';
import { notificationScript } from './decision-notifications.ts';
import { settings, loopback, installDir, home } from './config.ts';
import { clearFolderMemo, listProjects, projectNames } from './projects.ts';
import { projectsPage, projectPage } from './projects-page.ts';
import { renderDocsIndex, renderDoc, serveDocAsset, safeUnder } from './docs-page.ts';
import { handleHarnessRoutes, startHarness, isHarnessProject } from './harness-routes.ts';
import { handleTasksApi } from './harness/tasks-api.ts';
import { handleThemes, readThemes, injectTheme } from './themes.ts';
import { injectLocale } from './locale.ts';
import { RouteCache } from './route-cache.ts';
import { handleSharedApi } from './shared-api.ts';
import { handleSkillsApi } from './project-skills.ts';
import { catalog, handleRolesApi } from './harness/roles-api.ts';
import { handleServicesApi } from './services-api.ts';
import { activeServices, startServiceManager } from './services.ts';
import { handleDocsList } from './docs-list.ts';
import { startJobScanStore } from './jobs-cache-store.ts';
const s=settings();
const config=loadConfig();
const decisions=new DecisionService(s.root);
const checks=new CheckService(s.root,installDir(),Date.now,false,config.features?.priorityChecks);
const schedule=()=>{try{checks.schedule();}catch(e){console.error("Check scheduler:",e);}};
const scan=setInterval(schedule,60_000);scan.unref();
schedule();
startHarness(s.root);
// Project services (.board/services.json) run as the board's children on the project's port and are kept alive.
startServiceManager(s.root,config.features);
const routeCache=new RouteCache({dir:path.join(installDir(),'route-cache'),build:async(q,remote)=>(await handleProjects(q,config,[],async()=>({}),remote,decisions,checks))??new Response('not found',{status:404})});
if(process.env.NODE_ENV!=='test'){routeCache.preload();if(config.integrations.handoffQueues.enabled)startJobScanStore(installDir());setInterval(()=>void routeCache.warm(2*60_000),20_000).unref?.();}
const companies=new Companies({root:s.root,dataDir:installDir(),actions:true,ownerToken:s.token,sharePort:s.sharePort,shareOrigin:s.shareOrigin});
const stats=new StatsCache({raysRoot:s.root,claudeProjectsDir:s.claudeProjectsDir||path.join(home(),'.claude','projects'),dataDir:installDir()});
async function request(req:import('node:http').IncomingMessage):Promise<Request>{
  const host=req.headers.host||'localhost';const method=req.method||'GET';const headers=new Headers();
  for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value);
  let body:Buffer|undefined;if(method!=='GET'&&method!=='HEAD'){const chunks:Buffer[]=[];let size=0;for await(const c of req){size+=c.length;if(size>(req.url==='/api/decisions/answer'?MAX_JSON_BYTES:65536))throw Object.assign(Error('Request too large'),{status:413});chunks.push(c);}body=Buffer.concat(chunks);}
  return new Request(new URL(req.url||'/',`http://${host}`),{method,headers,body});
}
async function send(res:import('node:http').ServerResponse,r:Response){res.writeHead(r.status,{...Object.fromEntries(r.headers),'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(Buffer.from(await r.arrayBuffer()));}
const guest=s.sharePort===undefined?null:createServer(async(req,res)=>{try{await send(res,await companies.handle(await request(req),'tailnet',req.socket.remoteAddress));}catch{res.writeHead(404).end();}});

const html=(body:string)=>new Response(body,{headers:{'content-type':'text/html; charset=utf-8'}});
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const server=createServer(async(req,res)=>{
  try {
    // Reject DNS rebinding and non-loopback Host values.
    const host=req.headers.host;
    if(!req.url?.startsWith('/')||req.url.startsWith('//')||Object.keys(req.headers).some(k=>/^(tailscale-|x-forwarded-|forwarded$)/i.test(k))){res.writeHead(403).end();return;}
    if (![`${loopback}:${s.port}`,`${[127,0,0,1].join(".")}:${s.port}`,`[::1]:${s.port}`].includes(host || '')) {res.writeHead(403).end();return;}
    const u=new URL(req.url || '/',`http://${host}`); const p=u.pathname;
    if(req.method!=='GET'&&req.method!=='HEAD'){clearFolderMemo();if(!/\/(?:chat|model|wake)$/.test(p))routeCache.invalidate();}
    // The board listens on loopback only (Host checked above); a write must also come from a page it served.
    const owner=()=>req.method==='GET'||req.method==='HEAD'||req.headers.origin===`http://${host}`;
    let r:Response; let harness:Response|null=null;
    if (p==='/health' && req.method==='GET') r=Response.json({ok:true,owned:req.headers.authorization===`Bearer ${s.token}`});
    else if (p==='/shutdown' && req.method==='POST' && req.headers.authorization===`Bearer ${s.token}`) {r=Response.json({ok:true});res.once('finish',()=>{setTimeout(()=>process.exit(0),1500).unref();guest?.close();guest?.closeAllConnections();server.close();server.closeAllConnections();alt.close();alt.closeAllConnections();});}
    else if(p==='/board/sharing'||p==='/api/companies'||p.startsWith('/api/companies/')){
      const q=await request(req);r=ownerRequest(q,req.socket.remoteAddress)?await companies.owner(q):new Response('forbidden',{status:403});
    } else if(p==='/board/notifications.js') r=new Response(notificationScript(config.features?.lightweightNotifications),{headers:{'content-type':'text/javascript'}});
    else if(p==='/api/checks/run') {
      if(req.headers.origin!==`http://${host}`)r=Response.json({error:'Forbidden'},{status:403});
      else r=(await handleChecksApi(await request(req),u,checks))!;
    } else if(p.startsWith('/api/decisions') && p!=='/api/decisions/answer') {
      r=(await handleDecisionsApi(await request(req),u,decisions,loopback,req.socket.remoteAddress))??new Response('not found',{status:404});
    } else if(p==='/api/board/themes') {
      r=req.method==='GET'||req.headers.origin===`http://${host}`?await handleThemes(await request(req),config):Response.json({error:'Forbidden'},{status:403});
    } else if((/^\/api\/(?:rays|board\/project)\/[^/]+\/(?:wake|model|requests|harness-context)$/.test(p)||(/^\/api\/(?:rays|board\/project)\/[a-z0-9-]+\/chat$/.test(p)&&!u.searchParams.has('legacy')&&isHarnessProject(s.root,p.split('/').at(-2)!)))&&(harness=await handleHarnessRoutes(await request(req),s.root,projectNames(s.root),req.headers.origin===`http://${host}`&&decisions.hasToken(String(req.headers['x-decision-token']||'')),decisions))) {
      r=harness;
    } else if(req.method==='GET'&&(p==='/api/workers'||/^\/api\/rays\/[^/]+\/tasks(\/|$)/.test(p))) {
      r=handleTasksApi(await request(req),s.root,home())??new Response('not found',{status:404});
    } else if(/^\/api\/rays\/[^/]+\/chat$/.test(p)) {
      const ray=p.split('/')[3]!;
      if(!projectNames(s.root).includes(ray))r=new Response('not found',{status:404});
      else if(req.method==='GET')r=Response.json(chatFor(s,ray,u.searchParams.has("before")?Math.max(0,Math.floor(Number(u.searchParams.get("before")))||0):null,Number(u.searchParams.get("limit")||100)));
      else if(req.method==='POST'&&req.headers.origin===`http://${host}`&&decisions.hasToken(String(req.headers['x-decision-token']||''))){try{const q=await request(req);const {text}=await q.json();if(typeof text!=='string')throw Error();r=Response.json(sendNote(s.root,ray,'board','chat',text),{status:202});}catch{r=Response.json({error:'Invalid message'},{status:400});}}
      else r=new Response('forbidden',{status:403});
    } else if(/^\/api\/rays\/[^/]+\/usage$/.test(p)) {
      r=Response.json(config.integrations.usageProxy.enabled?await sessionUsage({...s,usageProxyDb:config.integrations.usageProxy.path},p.split('/')[3]!):null);
    } else if(p.startsWith('/api/board/shared/')) {
      r=(await handleSharedApi(await request(req),config))??new Response('not found',{status:404});
    } else if(/^\/api\/rays\/[\w.-]+\/skills$/.test(p)||p==='/api/board/defaults') {
      r=(await handleSkillsApi(await request(req),s.root,owner,async()=>catalog(process.env.RAY_BOARD_MODELS_URL??'')))??new Response('not found',{status:404});
    } else if(/^\/api\/rays\/[\w-]+\/roles$/.test(p)) {
      r=(await handleRolesApi(await request(req),s.root,owner))??new Response('not found',{status:404});
    } else if(/^\/api\/rays\/[\w.-]+\/services(\/|$)/.test(p)) {
      r=(await handleServicesApi(await request(req),s.root,activeServices(),owner))??new Response('not found',{status:404});
    } else if(/^\/api\/rays\/[\w.-]+\/docs$/.test(p)) {
      r=handleDocsList(await request(req),s.root)??new Response('not found',{status:404});
    } else if((p==='/api/projects/test-connection'||p==='/api/projects/create'||p==='/api/projects/providers'||p==='/board/connect'||/^\/board\/(?:skills|workers|code|services)$/.test(p)||p==='/api/board/projects'||p.startsWith('/api/board/project/')||p.startsWith('/board/p/'))&&!/\/chat$|\/usage$/.test(p)) {
      const q=await request(req);
      // Board and project data answer at once from the last built answer (kept on disk) and are rebuilt in the background.
      r=req.method==='GET'&&/^\/api\/board(?:\/projects|\/project\/[^/]+)$/.test(p)&&process.env.NODE_ENV!=='test'
        ?await routeCache.get(p+u.search,q,req.socket.remoteAddress)
        :(await handleProjects(q,config,[],async()=>({}),req.socket.remoteAddress,decisions,checks))??new Response('not found',{status:404});
    } else if(p==='/board/stats' &&req.method==='GET')r=html((await stats.get()).html);
    else if((p==='/api/board/stats'||p==='/api/stats')&&req.method==='GET')r=new Response((await stats.get()).json,{headers:{'content-type':'application/json'}});
    else if(/^\/api\/board\/project\/[a-z][a-z0-9-]{0,63}\/usage$/.test(p)&&req.method==='GET'){const ray=p.split('/')[4]!;r=projectNames(s.root).includes(ray)?Response.json(config.integrations.usageProxy.enabled?await sessionUsage({...s,usageProxyDb:config.integrations.usageProxy.path},ray):null):new Response('not found',{status:404});}
    else if(/^\/api\/board\/project\/[a-z][a-z0-9-]{0,63}\/chat$/.test(p)&&req.method==='POST'){
      if(req.headers.origin!==`http://${host}`||!decisions.hasToken(String(req.headers['x-decision-token']||'')))r=Response.json({error:'Forbidden'},{status:403});
      else try{const q=await request(req);const {text}=await q.json();if(typeof text!=='string')throw Error();r=Response.json(sendNote(s.root,p.split('/')[4]!,'board','chat',text),{status:202});}catch{r=Response.json({error:'Invalid message'},{status:400});}
    } else if(/^\/api\/board\/project\/[a-z][a-z0-9-]{0,63}\/chat$/.test(p)&&req.method==='GET'){
      const ray=p.split('/')[4]!;r=projectNames(s.root).includes(ray)?Response.json(chatFor(s,ray,u.searchParams.has("before")?Math.max(0,Math.floor(Number(u.searchParams.get("before")))||0):null,Number(u.searchParams.get("limit")||100))):new Response('not found',{status:404});
    }
    else if(p==='/api/decisions/answer' && req.method==='POST') {
      r=(await handleDecisionsApi(await request(req),u,decisions,loopback,req.socket.remoteAddress))!;
    } else if(req.method!=='GET') r=new Response('read only',{status:405});
    else if (['/','/board','/board/projects','/board/all'].includes(p)) {
      // Initial HTML also exposes the real project names before browser JS loads.
      const initial=listProjects(s.root,[],{}).map(x=>`<div class="prow stopped"><a class="name" href="/board/p/${encodeURIComponent(x.ray)}">${esc(x.ray)}</a><span class="vision">${esc(x.vision)}</span></div>`).join('');
      r=html(projectsPage(decisions.issueToken()).replace('<main class="list" id="list"></main>',()=>`<main class="list" id="list">${initial}</main>`));
    } else if(p==='/board/decisions') {
      const items=decisions.list().filter(x=>x.state==='pending'||x.applicationPending).map(x=>{const ray=x.ray;return `<section><h2>${esc(x.decision.title)}</h2><p><a href="/board/p/${encodeURIComponent(ray)}?decision=${encodeURIComponent(x.id)}">${esc(ray)} · ${esc(x.id)}</a></p>${x.decision.questions ? '<p>Open the project link to complete this questionnaire.</p></section>' : `<p>${esc(x.decision.question)}</p><form data-ray="${esc(ray)}" data-id="${esc(x.id)}">${x.decision.options.map((o:any)=>`<label><input type="radio" name="key" value="${esc(o.key)}"> ${esc(o.label)}${o.detail?`<p>${esc(o.detail)}</p>`:''}${(o.images||[]).map((img:string)=>`<img alt="${esc(o.label)}" src="/api/decisions/image?ray=${encodeURIComponent(ray)}&amp;path=${encodeURIComponent(img)}">`).join('')}</label>`).join('')}${x.decision.allowNote?'<label>Note <textarea name="note" maxlength="500"></textarea></label>':''}<button type="submit">Answer</button> <button type="submit" value="dismissed">Dismiss</button><output></output></form></section>`}`;});
      r=html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Decision inbox</title><style>body{color-scheme:dark;background:#0e1621;color:#e3eaf2;font:15px system-ui;margin:20px auto;max-width:900px;padding:0 16px}a{color:#b6c3d1}section{padding:16px;background:#132033;border:1px solid #22344a;margin:12px 0}label{display:block;margin:10px 0}img{max-width:220px;display:block}button,textarea{font:inherit}output{display:block;color:#e1b56a}p{white-space:pre-wrap}</style><body><a href="/board">Projects</a><h1>Decision inbox</h1>${items.join('')||'<p>No pending decisions</p>'}<script>document.addEventListener('submit',async e=>{const f=e.target;if(!f.matches('form[data-id]'))return;e.preventDefault();const data=new FormData(f),dismiss=e.submitter?.value==='dismissed';for(const b of f.querySelectorAll('button'))b.disabled=true;try{const r=await fetch('/api/decisions/answer',{method:'POST',headers:{'content-type':'application/json','x-decision-token':${JSON.stringify(decisions.issueToken())}},body:JSON.stringify({ray:f.dataset.ray,id:f.dataset.id,key:dismiss?'dismissed':data.get('key')||'',note:dismiss?'':data.get('note')||''})});if(!r.ok)throw Error('Answer failed');f.closest('section').remove()}catch(e){f.querySelector('output').textContent=e.message;for(const b of f.querySelectorAll('button'))b.disabled=false}})</script></body></html>`);
    } else if(p==='/api/board') r=Response.json({projects:listProjects(s.root,[],{}),editEnabled:false});
    else if(p==='/board/docs') r=html(renderDocsIndex(s.root,projectNames(s.root),u.searchParams.get('ray')));
    else if(p==='/board/doc') r=renderDoc(s.root,u.searchParams.get('path')||'');
    else if(p==='/board/doc-asset') r=serveDocAsset(s.root,u.searchParams.get('path')||'');
    else r=new Response('not found',{status:404});
    // Every board page carries the board's theme (colours, fonts, size, the Apetown layout) and the English/Russian switch.
    if((p==='/'||p==='/board'||p.startsWith('/board/'))&&p!=='/board/doc-asset'&&r.headers.get('content-type')?.includes('text/html')){const headers=new Headers(r.headers);headers.delete('content-length');r=new Response(injectLocale(injectTheme(await r.text(),readThemes(config.dataDir),true),config.features?.settingsLanguage),{status:r.status,headers});}
    res.writeHead(r.status,{...Object.fromEntries(r.headers),'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(Buffer.from(await r.arrayBuffer()));
  } catch(e){console.error(e);if(!res.headersSent)res.writeHead((e as {status?:number})?.status===413?413:500);res.end((e as {status?:number})?.status===413?'Request too large':'board error');}
});
server.on('error',e=>{console.error(e);process.exitCode=1;});
// 'localhost' may resolve to ::1 only, and then the numeric loopback address was refused (1 Dec): listen on both loopbacks.
const alt=createServer((q,r)=>{server.emit('request',q,r);});alt.on('error',()=>{});
const start=()=>server.listen(s.port,[127,0,0,1].join('.'),()=>{alt.listen(s.port,'::1');console.log(`Board: http://${loopback}:${s.port}/board`);});
server.on('error',()=>{guest?.close();guest?.closeAllConnections();});
if(guest){guest.once('error',e=>{console.error(e);process.exitCode=1;});guest.listen(s.sharePort,[127,0,0,1].join('.'),start);}else start();
