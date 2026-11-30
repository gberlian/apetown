// Record the actual browser, with a visible pointer for the presentation.
import { spawn, spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!process.argv[2]) throw new Error('Usage: node docs/presentation/capture.mjs CAPTURE_DIRECTORY');
const captureDir = path.resolve(process.argv[2]);
await mkdir(captureDir, { recursive: true });
const temp = await mkdtemp(path.join(await realpath(tmpdir()), 'apetown-capture-'));
const home = path.join(temp, 'home');
await mkdir(home);

function freePort(host) {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

const loop = [127, 0, 0, 1].join('.');
const boardPort = await freePort('localhost');
const debugPort = await freePort(loop);
const sitePort = await freePort('localhost');
const board = `http://localhost:${boardPort}`;
const site = `http://localhost:${sitePort}`;
const project = board + '/board/p/repair-club';
const example = path.join(repo, 'examples', 'club-page');
const env = {
  ...process.env, HOME: home, RAYS_ROOT: path.join(home, 'rays'),
  RAY_RUNTIME: 'node', RAY_BOARD_PORT: String(boardPort), RAY_NO_BROWSER: '1',
  NODE_OPTIONS: '--dns-result-order=ipv4first',
};

function install(...args) {
  const result = spawnSync('bash', ['install.sh', ...args], { cwd: repo, env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || String(result.error));
}

async function until(fn, description) {
  let last;
  for (let i = 0; i < 100; i++) {
    try {
      if (await fn()) return;
    } catch (error) {
      last = error;
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${description}`, { cause: last });
}

let browser, preview, socket, installed;
let sequence = 0;
const pending = new Map();
const scenes = [];
let onFrame;

function cdp(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Chrome did not answer ${method}`));
    }, 10_000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

const selector = value => 'document.querySelector(' + JSON.stringify(value) + ')';
const waitFor = value => until(() => evaluate(`!!${selector(value)}`), value);

async function pointer(x, y, pressed = false) {
  await evaluate(`(()=> {
    let pointer = document.getElementById('presentation-pointer');
    if (!pointer) {
      pointer = document.createElement('div');
      pointer.id = 'presentation-pointer';
      pointer.style.cssText = 'position:fixed;pointer-events:none;border:2px solid white;border-radius:50%;width:18px;height:18px;z-index:2147483647;box-shadow:0 0 0 2px #07120c80;transform:translate(-50%,-50%)';
      document.body.append(pointer);
    }
    Object.assign(pointer.style,{left:${JSON.stringify(x + 'px')},top:${JSON.stringify(y + 'px')},background:${JSON.stringify(pressed ? '#cfe798' : '#19392a')},scale:${JSON.stringify(pressed ? '1.45' : '1')}});
  })()`);
}

let mouse = [1040, 620];
async function click(value) {
  await waitFor(value);
  const node = selector(value);
  const [x, y] = await evaluate(`(()=> {
    const el = ${node};
    el.scrollIntoView({block:'nearest', inline:'nearest'});
    const r = el.getBoundingClientRect();
    return [Math.round(r.x+r.width/2), Math.round(r.y+r.height/2)];
  })()`);
  const [fromX, fromY] = mouse;
  for (let i = 1; i <= 6; i++) {
    const step = 1 - (1 - i / 6) ** 2;
    await pointer(fromX + (x-fromX)*step, fromY + (y-fromY)*step);
    await delay(22);
  }
  mouse = [x, y];
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await pointer(x, y, true);
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await delay(145);
  try { await pointer(x, y); } catch {} // The click can navigate to a fresh document.
}

async function type(field, value) {
  await click(field);
  for (const chunk of value.match(/.{1,5}/gu)) {
    await cdp('Input.insertText', { text: chunk });
    await delay(25);
  }
  await delay(210);
}

async function go(url, ready) {
  await cdp('Page.navigate', { url });
  await until(() => evaluate(`location.href.startsWith(${JSON.stringify(url)}) && !!${selector(ready)}`), ready);
}

async function record(name, action) {
  const folder = path.join(captureDir, name);
  await mkdir(folder, { recursive: true });
  const frames = [];
  const writes = [];
  const still = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  const started = performance.now();
  function save(data) {
    const at = Math.round(performance.now() - started);
    const filename = `frame-${String(frames.length).padStart(4, '0')}.jpg`;
    frames.push({ filename, at });
    writes.push(writeFile(path.join(folder, filename), Buffer.from(data, 'base64')));
  }
  save(still.data);
  onFrame = save;
  try {
    await action();
  } finally {
    onFrame = undefined;
    await Promise.all(writes);
  }
  scenes.push({ name, frames, duration: Math.round(performance.now() - started) });
  console.log(`Captured ${name} (${frames.length} frames)`);
}

try {
  install();
  installed = true;
  preview = spawn('python3', ['-m', 'http.server', String(sitePort), '--bind', loop, '--directory', example], { env, stdio: 'ignore' });
  await until(async () => (await fetch(site)).ok, 'site preview');
  browser = spawn(chromePath, [
    '--headless=new', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-sync',
    '--disable-extensions', '--disable-default-apps', '--no-first-run', '--no-proxy-server',
    `--host-resolver-rules=MAP localhost ${loop}`, `--user-data-dir=${path.join(temp, 'chrome')}`,
    `--remote-debugging-port=${debugPort}`, `--remote-debugging-address=${loop}`, 'about:blank',
  ], { stdio: 'ignore' });
  let target;
  await until(async () => {
    const list = await (await fetch(`http://${loop}:${debugPort}/json/list`)).json();
    target = list.find(tab => tab.type === 'page');
    return target;
  }, 'Chrome target');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  socket.addEventListener('message', event => {
    const { id, result, error, method, params } = JSON.parse(event.data);
    if (method === 'Page.screencastFrame') {
      onFrame?.(params.data);
      cdp('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
      return;
    }
    const waiting = pending.get(id);
    if (!waiting) return;
    pending.delete(id);
    clearTimeout(waiting.timeout);
    error ? waiting.reject(new Error(error.message)) : waiting.resolve(result);
  });
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1440, maxHeight: 900 });

  await go(site + '/', 'img.hero-photo');
  await until(() => evaluate('document.querySelector(".hero-photo").naturalWidth > 0'), 'hero image');
  await record('preview', async () => {
    await delay(2400);
    await click('a.button[href="#visit"]');
    await delay(2300);
  });

  await go(board + '/board/projects', '#new:not([hidden])');
  await record('create', async () => {
    await delay(650);
    await click('#new');
    await type('[name=name]', 'repair-club');
    await click('#form button[type=submit]');
    await waitFor('[name=note-vision]');
    await delay(750);
    await click('#pclose');
    await waitFor('.card .decision-wait');
    await delay(1950);
  });

  await record('answer', async () => {
    await click('.card .decision-wait');
    await type('[name=note-vision]', 'A neighborhood that keeps everyday things in use.');
    await type('[name=note-purpose]', 'Help first-time visitors plan a free repair session.');
    await type('[name=note-roles]', 'The organizer approves details. The agent builds the site.');
    await type('[name=note-first-result]', 'A one-page site with the next session, venue, and what to bring.');
    await delay(750);
    await click('#card-decision-form button[type=submit]');
    await waitFor('[name=note-domain-region]');
    await delay(1250);
  });

  await record('proof', async () => {
    await type('[name=note-domain-region]', 'Bellwether neighborhood repair club');
    await click('[name=key-direction][value=sources]');
    await click('#card-decision-form button[type=submit]');
    await until(() => evaluate('document.querySelector("#pbody")?.innerText.includes("Plan saved")'), 'saved plan');
    await click('#pclose');
    await waitFor('.col.done .card');
    if (!await evaluate('document.querySelector(".col.done .card")?.innerText.includes("answer.json")')) throw new Error('Saved answer proof is missing');
    await delay(3250);
  });

  const ray = path.join(home, 'rays', 'repair-club');
  for (const name of ['index.html', 'style.css', 'workbench.jpg', 'checks']) {
    await cp(path.join(example, name), path.join(ray, name), { recursive: true });
  }
  const goal = path.join(ray, 'GOALS.md');
  const exampleGoals = await readFile(path.join(example, 'GOALS.md'), 'utf8');
  const website = exampleGoals.slice(exampleGoals.indexOf('## 1.'), exampleGoals.indexOf('<!-- domain-discovery-v1 -->')).replace('## 1.', '## 3.');
  await writeFile(goal, (await readFile(goal, 'utf8')).replace('## 1. First result', '## 1. Project brief') + '\n\n' + website);
  await mkdir(path.join(ray, 'decisions', 'pending'), { recursive: true });
  await cp(path.join(example, 'decisions', 'pending', 'page-review.json'), path.join(ray, 'decisions', 'pending', 'page-review.json'));
  await go(project, '.card[data-id="3"]');

  await record('check', async () => {
    await click('.card[data-id="3"][data-i="0"]');
    await until(() => evaluate('[...document.querySelectorAll("[role=tab]")].some(tab=>tab.textContent==="Check")'), 'Check tab');
    await evaluate('[...document.querySelectorAll("[role=tab]")].find(tab=>tab.textContent==="Check").classList.add("film-check")');
    await click('.film-check');
    await waitFor('[data-check-run]');
    await delay(550);
    await click('[data-check-run]');
    await until(() => evaluate('document.querySelector(".check-state")?.textContent.toLowerCase()==="pass"'), 'passing check');
    await evaluate('document.querySelector(".check-output:last-child")?.scrollIntoView({ behavior:"smooth",block:"nearest" })');
    await delay(3200);
  });

  await go(project + '?decision=page-review', '#card-decision-form');
  await record('review', async () => {
    await delay(5100);
  });

  await go(site + '/', 'img.hero-photo');
  await record('close', async () => {
    await delay(4900);
  });
  await writeFile(path.join(captureDir, 'capture.json'), JSON.stringify(scenes));
} finally {
  socket?.close();
  browser?.kill();
  preview?.kill();
  try {
    if (installed) install('--uninstall', '--purge');
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
