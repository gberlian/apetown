import * as fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { check, internalWords } from '../../tools/rpm-check.ts';

export type HarnessConfig = { provider: 'claude' | 'codex'; auth: 'relay' | 'oauth' | 'apikey'; model: string };
export type Connection = { ok: boolean; model: string; detail: string };
export type NewProjectDeps = {
  testConnection: (cfg: HarnessConfig) => Promise<Connection>;
  enqueue: (root: string, ray: string, item: {at: string; kind: 'owner'; text: string; ref: string}) => unknown;
  startHarness: (root: string, ray: string) => unknown;
};
export const FIRST_MESSAGE = 'start: read your README and GOALS, then begin the [~] card';
export function validProjectName(name: unknown): name is string {
  return typeof name === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(name) && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(name);
}
function registry(root: string): string {
  try { return fs.readFileSync(path.join(root, 'rays.txt'), 'utf8'); }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return ''; throw e; }
}
export function validateProject(root: string, body: unknown) {
  const b = body as Record<string, unknown> | null;
  if (!b || !validProjectName(b.name)) throw new Error('Name: lowercase letters, digits and dashes (up to 64).');
  const name = b.name;
  if (fs.readdirSync(root).some(x => x.toLowerCase() === name) || registry(root).split(/\r?\n/).some(x => x.trim().toLowerCase() === name)) throw new Error('Project already exists.');
  if (typeof b.mission !== 'string' || !b.mission.trim() || b.mission.length > 500 || /[\r\n\x00-\x1f]/.test(b.mission)) throw new Error('Enter a one-line mission (up to 500 characters).');
  if (b.provider !== 'claude' && b.provider !== 'codex') throw new Error('Choose Claude or Codex.');
  if (b.auth !== 'oauth' && !(b.provider === 'claude' && (b.auth === 'relay' || b.auth === 'apikey'))) throw new Error('Choose a supported sign-in method.');
  const cfg: HarnessConfig = { provider: b.provider, auth: b.auth, model: '' };
  return { name, mission: b.mission.trim(), cfg };
}
async function dependencies(): Promise<NewProjectDeps> {
  const [{testConnection}, {enqueue}, {startHarness}] = await Promise.all([import('./harness/provider.ts'), import('./harness/inbox.ts'), import('./harness/runner.ts')]);
  return {testConnection, enqueue, startHarness};
}
export async function testNewProject(root: string, body: unknown, deps?: NewProjectDeps) {
  const {cfg} = validateProject(root, body);
  return (deps ?? await dependencies()).testConnection(cfg);
}
function seed(name: string, mission: string) {
  const plain = !internalWords(mission).length && mission.split(/\s+/).length <= 28 && !/[.!?]\s/.test(mission);
  const result = plain ? `One verified outcome for this mission: ${mission.replace(/[.!?]+$/, '')}.` : 'One verified outcome that meets the mission described in the project overview.';
  return `# ${name}\n\n**Ultimate Vision:** ${mission}\n**Ultimate Purpose:** Deliver the mission with evidence the owner can evaluate.\n**Roles:** Project builder, reviewer.\n**Week of ${new Date().toISOString().slice(0,10)}:** done: none; crossed off: none; carried over: none.\n\n## 1. First mission outcome\n- **Result:** ${result}\n- **Purpose:** So that the owner can judge progress against the mission.\n- **Plan:**\n  - [~] Review the mission and define the first acceptance criteria (session, 15m)\n  - [ ] * Deliver and verify the first outcome (session, 1h)\n  - [ ] Record evidence and ask the owner to review (session, 15m)\n- **Check:** Evidence is recorded in the first outcome report.\n  check: run git log -1 --format=%s -- docs/first-outcome.md\n- **Now:** Mission received; the session is defining acceptance criteria.\n`;
}
function git(dir: string, ...args: string[]) { execFileSync('git', args, {cwd:dir, stdio:'pipe', timeout:15000, windowsHide:true}); }
function addRegistry(root: string, name: string) {
  const file = path.join(root,'rays.txt'), before = registry(root);
  const temp = path.join(root, `.new-registry-${process.pid}-${name}`);
  try { fs.writeFileSync(temp, before + (before && !before.endsWith('\n') ? '\n' : '') + name + '\n', {flag:'wx'}); fs.renameSync(temp,file); }
  finally { fs.rmSync(temp,{force:true}); }
  return () => {
    const current = registry(root);
    if (current === before + (before && !before.endsWith('\n') ? '\n' : '') + name + '\n') {
      fs.writeFileSync(file,before);
    } else fs.writeFileSync(file,current.split(/(?<=\n)/).filter(x=>x.trim()!==name).join(''));
  };
}
const pending = new Set<string>();
export async function createNewProject(root: string, body: unknown, deps?: NewProjectDeps) {
  root = fs.realpathSync(root);
  const {name, mission, cfg} = validateProject(root,body);
  const key = path.join(root,name);
  if (pending.has(key)) throw new Error('Project creation already in progress.');
  pending.add(key);
  let temp: string | undefined, published = false, undo: (()=>void) | undefined;
  try {
    const d = deps ?? await dependencies();
    const connection = await d.testConnection(cfg);
    if (!connection.ok || !connection.model) throw new Error(connection.detail || 'Connection failed.');
    validateProject(root,body);
    temp = fs.mkdtempSync(path.join(root,'.new-project-'));
    for (const folder of ['plans','decisions','insights','docs','.board']) fs.mkdirSync(path.join(temp,folder));
    for (const folder of ['plans','decisions','insights','docs']) fs.writeFileSync(path.join(temp,folder,'.gitkeep'),'');
    const goals = seed(name,mission);
    if (!check(goals).ok) throw new Error('Initial goals did not pass RPM validation.');
    fs.writeFileSync(path.join(temp,'GOALS.md'),goals);
    fs.writeFileSync(path.join(temp,'README.md'),`# ${name}\n\n${mission}\n\n| Repo | Path |\n| --- | --- |\n| Project folder | . |\n`);
    fs.writeFileSync(path.join(temp,'.board','harness.json'),JSON.stringify({...cfg, model:connection.model},null,2)+'\n');
    fs.writeFileSync(path.join(temp,'.gitignore'),'.board/harness/\n');
    git(temp,'init'); git(temp,'add','--all'); git(temp,'-c','user.name=Apetown','-c','user.email=apetown@localhost','commit','-m','Initialize project');
    validateProject(root,body);
    fs.renameSync(temp,key); temp=undefined; published=true;
    await d.enqueue(root,name,{at:new Date().toISOString(),kind:'owner',text:FIRST_MESSAGE,ref:'new-project'});
    undo = addRegistry(root,name);
    // The runner may return a long-lived loop; do not await that loop.
    const running = d.startHarness(root,name);
    if (running && typeof (running as PromiseLike<unknown>).then === 'function') void Promise.resolve(running).catch(e=>console.error('Harness startup failed:',e));
    return {ok:true,ray:name,href:`/board/p/${encodeURIComponent(name)}`,model:connection.model};
  } catch(e) {
    if (undo) undo();
    if (published) fs.rmSync(key,{recursive:true,force:true});
    throw e;
  } finally { if(temp) fs.rmSync(temp,{recursive:true,force:true}); pending.delete(key); }
}
