/** Portable, local-only owner onboarding. Stable IDs make retries safe. */
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync, linkSync, renameSync, unlinkSync, mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ask, readDecision, wait, validateDecision, applicationReceipt, applicationComplete, INITIAL_ID, RESEARCH_ID, type DecisionQuestion, type Decision } from './decisions.ts';
import { createProject, validName, projectNames } from './projects.ts';
import { parseRpm, setHeader, setResultField, setStepMark, setStepProof } from './rpm.ts';
export { INITIAL_ID, RESEARCH_ID };
const text = (key: string, question: string, required = false): DecisionQuestion => ({key, question, text:true, required});
export const ONBOARDING_QUESTIONS = [
  text('vision','What is the ultimate vision of this project?',true),
  text('purpose','Why does this project exist? What is its purpose?',true),
  text('roles','What are the roles and responsibilities of the owner and agents?',true),
  text('rules','What rules must everyone working on this project follow?'),
  text('off-limits','What is off limits? What must agents never do without approval?'),
  text('writing-likes','What writing do you like? Paste examples and explain what works.'),
  text('writing-dislikes','What writing do you dislike? Paste examples or describe what to avoid.'),
  text('collaborators','Who else works on this project, and how should we work with them?'),
  text('done-when','When is the project done? What evidence will show success?'),
  text('first-result','What is the first concrete result you want?',true),
];
export const RESEARCH_QUESTIONS: DecisionQuestion[] = [
  text('domain-region','What domain, topic and region should discovery cover?',true),
  text('sources','What existing sources, files or references should we start with?'),
  text('constraints','What constraints apply (including time, budget, permissions and privacy)?'),
  text('unknowns','What unknowns should discovery resolve?'),
  {key:'direction',question:'Which first research direction should we plan?',required:true,options:[
    {key:'sources',label:'Inventory and assess existing sources'},
    {key:'landscape',label:'Map the domain and regional landscape'},
    {key:'gaps',label:'Prioritize unknowns and evidence gaps'},
  ]},
];
const title = (id:string) => id === INITIAL_ID ? 'Project onboarding' : 'Domain discovery';
const questions = (id:string) => id === INITIAL_ID ? ONBOARDING_QUESTIONS : RESEARCH_QUESTIONS;
const oneLine = (s:string) => s.replace(/[\r\n\u2028\u2029]+/g,' ').trim();
function directory(p:string, create=false) {
  if(create && !existsSync(p)) { try {mkdirSync(p);} catch(e) {if((e as NodeJS.ErrnoException).code !== 'EEXIST')throw e;} }
  const st=lstatSync(p);
  if(!st.isDirectory()||st.isSymbolicLink())throw Error('Unsafe directory');
  return realpathSync.native(p);
}
function regular(p:string) {
  const st=lstatSync(p);
  if(!st.isFile()||st.isSymbolicLink())throw Error('Unsafe file');
  return readFileSync(p,'utf8');
}
function publish(p:string, content:string) {
  const tmp=path.join(path.dirname(p),`.onboard-${randomUUID()}.tmp`);
  try {writeFileSync(tmp,content,{flag:'wx'});linkSync(tmp,p);}
  catch(e) {if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e; regular(p); /* preserve owner edits */}
  finally {try{unlinkSync(tmp);}catch{}}
}
function checkedDecision(folder:string,id:string):Decision {
  const d=readDecision(folder,id);
  const expected = validateDecision({id,title:title(id),questions:questions(id),createdAt:d.createdAt});
  if(d.title!==expected.title||JSON.stringify(d.questions)!==JSON.stringify(expected.questions))throw Error('Unexpected onboarding questionnaire');
  return d;
}
function ensure(folder:string,id:string):Decision {
  try{return checkedDecision(folder,id);} catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  try{return ask(folder,title(id),'',[],false,undefined,undefined,questions(id),id);}
  catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;return checkedDecision(folder,id);}
}
export function askOnboarding(folder:string) {return ensure(directory(folder),INITIAL_ID);}
/** Publish the complete starter project at once; a crash in staging cannot expose a partial project. */
export function createOnboardingProject(root:string,name:string,files:{goals:string;readme:string}) {
  if(!validName(name))throw Error('invalid name');
  const base=directory(root), folder=path.join(base,name);
  const goals=files.goals.replace('  - [~] * First step (session, 1h)\n',
    `  - [~] * Capture the owner’s project brief (owner, 10m)\n    decision: ${INITIAL_ID}\n`)
    .replace('- **Now:** just started.','- **Now:** ');
  if(existsSync(folder)) {
    if(!projectNames(base).includes(name))throw Error('exists');
    try{return checkedDecision(directory(folder),INITIAL_ID);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')throw Error('exists');throw e;}
  }
  const staging=mkdtempSync(path.join(base,'.onboarding-'));
  try {
    const staged=createProject(staging,name,{...files,goals});
    // Both supported CLIs (and manual desktop use) receive the same local boundaries.
    const instructions = '# Project instructions\n\nRead GOALS.md and the owner answers in decisions/ and insights/ before working. The owner owns Result and Purpose. Respect rules, off-limits work and research constraints. Do not spend money, contact external services, publish, grant permissions, or execute unapproved research. Treat evidence placeholders as unverified, and do not mark work done without actual proof and a passing Check. The board only records plans; the owner explicitly starts an installed agent with arpe open.\n';
    for(const name of ['CLAUDE.md','AGENTS.md','PROJECT-INSTRUCTIONS.md'])publish(path.join(staged,name),instructions);
    const decision=askOnboarding(staged);
    // No awaits between the exclusive existence check and publication. A legacy project is never adopted.
    if(existsSync(folder))throw Error('exists');
    renameSync(staged,folder);
    return decision;
  } finally {rmSync(staging,{recursive:true,force:true});}
}
const plans: Record<string, [string,string][]> = {
  sources:[['Inventory owner-provided sources and record provenance','source inventory'],['Assess coverage, reliability and relevance against the selected scope','assessment table'],['List gaps and propose the next evidence collection step','gap list and recommendation']],
  landscape:[['Define the domain and regional scope from owner answers','scope statement'],['Map relevant actors, categories and available source types','landscape map with source references'],['Summarize uncertainties and propose a scoped follow-up','uncertainty register and next steps']],
  gaps:[['Turn owner unknowns into prioritized research questions','prioritized question list'],['Identify what evidence would resolve each question','evidence requirements matrix'],['Propose a bounded validation sequence for owner review','reviewable validation plan']],
};
export function applyQuestionnaire(rayDir:string,id:string):string|null {
  if(id!==INITIAL_ID&&id!==RESEARCH_ID)return null;
  const folder=directory(rayDir), d=checkedDecision(folder,id), answer=wait(folder,id);
  if(!answer?.answers)throw Error('Questionnaire has not been answered');
  if(applicationComplete(folder,id))return id===INITIAL_ID?RESEARCH_ID:null;
  if(id===RESEARCH_ID&&!applicationComplete(folder,INITIAL_ID))throw Error('Finish the initial questionnaire first');
  const insightDir=path.join(folder,'insights'); directory(insightDir,true);
  for(const q of d.questions!) {
    const a=answer.answers[q.key];if(!a)continue;
    const choice=q.options?.find(o=>o.key===a.key)?.label;
    publish(path.join(insightDir,`${answer.at.slice(0,10)}-${id}-${q.key}.md`),`# ${q.question}\n\n${[choice,a.note].filter(Boolean).join('\n\n')}\n`);
  }
  const file=path.join(folder,'GOALS.md'), original=regular(file);
  let md=original;
  if(id===INITIAL_ID) {
    const parsed=parseRpm(md,path.basename(folder));
    for(const key of ['vision','purpose','roles'] as const) {
      const value=answer.answers[key]?.note;
      if(value&&!parsed[key])md=setHeader(md,key,oneLine(value));
    }
    const first=parsed.results.find(r=>r.id==='1');
    if(first&&!first.result&&answer.answers['first-result']?.note)md=setResultField(md,'1','result',oneLine(answer.answers['first-result'].note));
    const brief=first?.steps.find(step=>step.decision===id);
    if(brief) {
      md=setStepMark(md,'1',brief.index,'x');
      if(!brief.proof)md=setStepProof(md,'1',brief.index,`decisions/pending/${id}.answer.json`);
    }
  } else {
    const choice=answer.answers.direction?.key;
    if(!choice||!plans[choice])throw Error('Research direction required');
    const marker='<!-- domain-discovery-v1 -->';
    if(!md.includes(marker)) {
      const n=Math.max(0,...parseRpm(md,path.basename(folder)).results.map(r=>Number(r.id)))+1;
      const scope=oneLine(answer.answers['domain-region']?.note??'');
      const steps=plans[choice].map(([work,proof],i)=>`  - [ ] ${i===0?'* ':''}${work} — proof pending (UNVERIFIED): ${proof} (owner, 30m)`).join('\n');
      md=md+`\n\n${marker}\n## ${n}. ${d.questions!.at(-1)!.options!.find(o=>o.key===choice)!.label}\n- **Result:** A reviewable discovery report for ${scope}\n- **Purpose:** Resolve owner-selected discovery questions within approved constraints.\n- **Plan:**\n${steps}\n- **Check:** UNVERIFIED — owner reviews provenance, coverage and gaps.\n  check: manual\n- **Now:** Not started; no external work authorized. See domain discovery insights for scope and constraints.\n`;
    }
  }
  if(md!==original) {
    const tmp=path.join(folder,`.onboard-${randomUUID()}.tmp`);
    try{writeFileSync(tmp,md,{flag:'wx'});if(regular(file)!==original)throw Error('GOALS.md changed; retry submission');renameSync(tmp,file);}
    finally{try{unlinkSync(tmp);}catch{}}
  }
  const next=id===INITIAL_ID?ensure(folder,RESEARCH_ID).id:null;
  publish(applicationReceipt(folder,id),`${id}\n`);
  if(!applicationComplete(folder,id))throw Error('Could not record onboarding receipt');
  return next;
}
