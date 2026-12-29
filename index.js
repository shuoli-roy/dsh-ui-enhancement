/**
 * Host half of DSH UI Enhancement.
 *
 * The profile plugin runs in the Desktop shell's ELECTRON_RUN_AS_NODE child,
 * so it cannot open a BrowserWindow. Instead this half:
 *   1. polls the Harness session/agent services for pet state,
 *   2. writes a tiny state.json,
 *   3. compiles/launches a small .NET WinForms helper that owns a transparent,
 *      always-on-top, click-through desktop window.
 *
 * The helper only appears while the DSH window is minimized or not foreground;
 * while DSH is focused the in-window pixel pet stays visible. All of this is
 * best-effort: a compile/launch failure never affects Harness itself.
 */
import { execFile, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const inject = ['sessions', 'agents'];

const here = path.dirname(fileURLToPath(import.meta.url));
const isWindows = process.platform === 'win32';
const dataDir = isWindows
  ? path.join(process.env.APPDATA || path.join(homedir(), 'AppData', 'Roaming'), 'dsh-ui-enhancement-pet')
  : path.join(homedir(), '.dsh-ui-enhancement-pet');
const stateFile = path.join(dataDir, 'state.json');
const logFile = path.join(dataDir, 'host.log');
const helperSource = path.join(here, 'pet-native.cs');
const helperAssets = path.join(here, 'pet-native.json');
const helperPage = path.join(here, 'pet-native.html');
const webviewDir = path.join(here, 'webview2');
const helperExe = path.join(dataDir, 'DSHUIEnhancementPet.exe');
const cscCandidates = [
  path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
  path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
];

let timer = null;
let child = null;
let disposed = false;
let lastWritten = '';
let launching = false;
let launchError = '';
let lastCompileAttempt = 0;
let currentCtx = null;
const approvals = new Map();
const titles = new Map();
const runningSince = new Map();
const doneUntil = new Map();

function log(message) {
  try {
    mkdirSync(dataDir, { recursive: true });
    const line = `[${new Date().toISOString()}] ${message}\n`;
    writeFileSync(logFile, line, { flag: 'a' });
  } catch { /* best-effort */ }
}

function petMode(now = Date.now()) {
  if (approvals.size > 0) return 'attention';
  if (runningSince.size > 0) return 'working';
  for (const until of doneUntil.values()) if (until > now) return 'done';
  return 'idle';
}

function sessionTitle(session) {
  return session?.displayTitle || titles.get(session?.id) || session?.title || session?.name || session?.id || '未命名会话';
}

function buildPetState() {
  const mode = petMode();
  let title = '';
  let body = '';
  let list = [];
  try { list = currentCtx && typeof currentCtx.sessions?.list === 'function' ? currentCtx.sessions.list() : []; } catch { list = []; }
  const byId = new Map();
  for (const session of list) if (session?.id) byId.set(session.id, session);
  const row = (id) => byId.get(id) || { id, displayTitle: '某会话' };
  if (mode === 'attention') {
    const items = [...approvals.values()].slice(0, 6);
    title = `需要你确认 · ${approvals.size} 项`;
    body = items.map((item, index) => {
      const name = sessionTitle(row(item.id));
      const tool = item.toolName ? ` · ${item.toolName}` : '';
      return `${index + 1}. 「${name}」${tool}`;
    }).join('\n');
    if (approvals.size > items.length) body += `\n…还有 ${approvals.size - items.length} 项`;
  } else if (mode === 'working') {
    const ids = [...runningSince.keys()];
    const items = ids.slice(0, 6);
    title = `正在干活…（${ids.length} 个会话）`;
    body = items.map((id, index) => `${index + 1}. 「${sessionTitle(row(id))}」`).join('\n');
    if (ids.length > items.length) body += `\n…还有 ${ids.length - items.length} 个`;
    if (doneUntil.size > 0) body += `\n—\n另有 ${doneUntil.size} 个已完成待查看`;
  } else if (mode === 'done') {
    const ids = [...doneUntil.keys()];
    const items = ids.slice(0, 6);
    title = '任务完成啦 🎉';
    body = items.map((id, index) => `${index + 1}. 「${sessionTitle(row(id))}」`).join('\n');
    if (ids.length > items.length) body += `\n…还有 ${ids.length - items.length} 个`;
  } else if (mode === 'idle') {
    title = '休息中 💤';
    body = '没有运行中的任务';
  }
  return { mode, title, body };
}

function writeState() {
  if (disposed) return;
  const text = JSON.stringify(buildPetState());
  if (text === lastWritten) return;
  lastWritten = text;
  try {
    mkdirSync(dataDir, { recursive: true });
    const staging = `${stateFile}.tmp`;
    writeFileSync(staging, text);
    renameSync(staging, stateFile);
  } catch (error) {
    log(`state write failed: ${error?.message || error}`);
  }
}

function observe(ctx) {
  try {
    let list = [];
    try { list = typeof ctx.sessions?.list === 'function' ? ctx.sessions.list() : []; } catch { list = []; }
    const live = new Set();
    for (const session of list) {
      const id = session?.id;
      if (!id) continue;
      live.add(id);
      // DSH 0.4's Host `ctx.sessions` is the SessionStore: it exposes Session
      // objects, not the Client's view-retention records (those live on the
      // browser Session Controller). The native helper prefers the browser
      // Client's pushed state when the modes agree, so the Host leaves
      // acknowledgement to the 120s done grace when no Client is reachable.
      let running = false;
      try { running = ctx.agents?.get?.(id)?.status === 'running'; } catch { running = false; }
      if (running) {
        if (!runningSince.has(id)) runningSince.set(id, Date.now());
        doneUntil.delete(id);
      } else if (runningSince.has(id)) {
        runningSince.delete(id);
        doneUntil.set(id, Date.now() + 120000);
      }
    }
    for (const id of [...runningSince.keys()]) if (!live.has(id)) runningSince.delete(id);
    for (const [id, until] of [...doneUntil]) if (!live.has(id) || until <= Date.now()) doneUntil.delete(id);
    for (const id of [...titles.keys()]) if (!live.has(id)) titles.delete(id);
    for (const id of [...approvals.keys()]) if (!live.has(id)) approvals.delete(id);
  } catch (error) {
    log(`observe failed: ${error?.message || error}`);
  }
  writeState();
}

function ensureWebViewRuntime() {
  if (!isWindows) return;
  try {
    mkdirSync(dataDir, { recursive: true });
    for (const file of ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll']) {
      copyFileSync(path.join(webviewDir, file), path.join(dataDir, file));
    }
  } catch (error) {
    log('webview runtime copy failed: ' + (error?.message || error));
  }
}

function compileHelper(done) {
  if (child || launching) return;
  if (!isWindows) { done(); return; }
  if (Date.now() - lastCompileAttempt < 60000) { done(); return; }
  lastCompileAttempt = Date.now();
  try { mkdirSync(dataDir, { recursive: true }); } catch { done(); return; }
  ensureWebViewRuntime();
  if (existsSync(helperExe)) {
    try {
      if (statSync(helperExe).mtimeMs >= statSync(helperSource).mtimeMs) { done(); return; }
    } catch { /* rebuild */ }
  }
  const csc = cscCandidates.find((candidate) => existsSync(candidate));
  if (!csc) { launchError = 'csc.exe not found'; log(launchError); done(); return; }
  launching = true;
  launchError = '';
  log(`compiling helper with ${csc}`);
  const args = [
    '/nologo', '/target:winexe', '/platform:x64', `/out:${helperExe}`,
    '/r:System.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll',
    `/r:${path.join(webviewDir, 'Microsoft.Web.WebView2.Core.dll')}`,
    `/r:${path.join(webviewDir, 'Microsoft.Web.WebView2.WinForms.dll')}`,
    `/win32manifest:${path.join(here, 'app.manifest')}`,
    helperSource,
  ];
  execFile(csc, args, { timeout: 120000, windowsHide: true }, (error, stdout, stderr) => {
    launching = false;
    if (error) {
      launchError = String(stderr || stdout || error.message || error).slice(-800);
      log(`compile failed: ${launchError}`);
    } else {
      log('helper compiled');
    }
    done();
  });
}

function launchHelper() {
  if (disposed || child || launching) return;
  if (!isWindows || !existsSync(helperExe) || !existsSync(helperAssets) || !existsSync(helperPage)) return;
  ensureWebViewRuntime();
  try {
    child = spawn(helperExe, [], {
      detached: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        DSH_UI_ENHANCEMENT_PET_STATE: stateFile,
        DSH_UI_ENHANCEMENT_PET_ASSETS: here,
        DSH_UI_ENHANCEMENT_PET_LOG: logFile,
        DSH_UI_ENHANCEMENT_PET_HOST_PID: String(process.pid),
        DSH_UI_ENHANCEMENT_PET_APP_PID: String(process.ppid),
      },
    });
    child.on('error', (error) => log(`helper spawn failed: ${error.message}`));
    child.on('exit', (code, signal) => {
      log(`helper exited code=${code} signal=${signal}`);
      child = null;
    });
    child.unref();
    log(`helper launched pid=${child.pid}`);
  } catch (error) {
    child = null;
    log(`helper launch failed: ${error?.message || error}`);
  }
}

function ensureRunning() {
  if (disposed) return;
  compileHelper(() => {
    launchHelper();
  });
}

export function apply(ctx) {
  currentCtx = ctx;
  log(`apply platform=${process.platform} sessions=${typeof ctx.sessions?.list} agents=${typeof ctx.agents?.get}`);
  if (!isWindows) return;
  try {
    ctx.on('agent/status', () => observe(ctx));
    ctx.on('agent/created', () => observe(ctx));
    ctx.on('agent/disposed', () => observe(ctx));
    ctx.on('session/event', (session, event) => {
      const type = event?.type;
      if (type === 'approval/asked') {
        approvals.set(session.id, { id: session.id, toolName: event.data?.toolName || '' });
      } else if (type === 'approval/decided') {
        approvals.delete(session.id);
      } else if (type === 'session/title') {
        const title = event.data?.title;
        if (typeof title === 'string' && title.trim()) titles.set(session.id, title.trim());
      } else {
        return;
      }
      observe(ctx);
    });
  } catch (error) {
    log(`listeners failed: ${error?.message || error}`);
  }

  ctx.effect(() => {
    ensureRunning();
    writeState();
    timer = setInterval(() => {
      observe(ctx);
      ensureRunning();
    }, 1200);
    if (typeof timer.unref === 'function') timer.unref();
    return () => {
      disposed = true;
      if (timer) { clearInterval(timer); timer = null; }
      if (child) {
        try { spawn('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
        child = null;
      }
    };
  }, 'ui-enhancement: native desktop pet');
}
