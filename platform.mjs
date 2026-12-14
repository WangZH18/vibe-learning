// 系统差异集中在这里；提示词始终走 stdin，不拼进 shell 命令。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync, spawn } from 'node:child_process';

export function claudeCommand(env = process.env) {
  const win = process.platform === 'win32';
  const override = env.VIBE_LEARNING_CLAUDE;
  const dirs = (env.PATH || env.Path || '').split(path.delimiter);
  const candidates = override ? [override] : dirs.flatMap(d => win
    ? [path.join(d, 'claude.exe'), path.join(d, 'claude.cmd')]
    : [path.join(d, 'claude')]);
  // VIBE_LEARNING_PATH_ONLY=1（测试用）：只看 PATH，不去别的固定位置找
  if (!override && win && !env.VIBE_LEARNING_PATH_ONLY) candidates.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
  for (const file of candidates) {
    try { if (!fs.statSync(file).isFile()) continue; } catch { continue; }
    if (win && /\.(cmd|bat)$/i.test(file)) {
      // npm 的 Windows shim 不能直接 execFile，也不把带引号的参数交给 cmd.exe。
      const cli = path.join(path.dirname(file), 'node_modules', '@anthropic-ai', 'claude-code', 'cli.js');
      if (fs.existsSync(cli)) return { file: process.execPath, args: [cli] };
      continue;
    }
    return { file, args: [] };
  }
  const e = new Error('找不到可运行的 Claude Code。请安装原生版，或用 VIBE_LEARNING_CLAUDE 指定 claude.exe 的完整路径。');
  e.code = 'ENOENT';
  throw e;
}

export function spawnClaude(args, options = {}) {
  const command = claudeCommand(options.env);
  return spawn(command.file, [...command.args, ...args], { ...options, windowsHide: true });
}

export function claudeSync(args, options = {}) {
  const command = claudeCommand(options.env);
  return execFileSync(command.file, [...command.args, ...args], { windowsHide: true, ...options });
}

// Codex：npm、pnpm、nvm 装的是 codex.cmd / codex.ps1（Windows）或 codex（软链），真正的入口是 @openai/codex/bin/codex.js；
// 也认独立安装的 codex.exe、Codex 桌面应用（Microsoft Store 包）自带的 codex.exe 和 VS Code 的 Codex 插件自带的 codex.exe。
// VIBE_LEARNING_CODEX 可以指定完整路径（install.ps1 会把 PowerShell 找到的写进去）；那个文件不在了（比如应用升级换了目录）就照常去找。
export function codexCommand(env = process.env) {
  const win = process.platform === 'win32';
  const override = String(env.VIBE_LEARNING_CODEX ?? '').trim().replace(/^"(.*)"$/, '$1');
  const dirs = (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  const extra = win && !env.VIBE_LEARNING_PATH_ONLY;
  if (extra) {
    const appData = env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    dirs.push(path.join(appData, 'npm'));
  }
  const names = win ? ['codex.exe', 'codex.cmd', 'codex.ps1'] : ['codex'];
  const lists = [
    override ? [override] : [],
    dirs.flatMap(d => names.map(n => path.join(d, n))),
    // 桌面应用：版本号在目录名里，升级会变，每次现找
    extra ? () => desktopCodex(env) : [],
    extra ? () => vscodeCodex() : [],
  ];
  for (const list of lists) for (const file of typeof list === 'function' ? list() : list) {
    try { if (!fs.statSync(file).isFile()) continue; } catch { continue; }
    if (/\.[cm]?js$/i.test(file)) return { file: process.execPath, args: [file] };
    if (win && /\.(cmd|bat|ps1)$/i.test(file)) {
      const js = shimTarget(file);
      if (js) return { file: process.execPath, args: [js] };
      // 认不出包的是什么：交给 cmd / PowerShell 去跑（参数只有 app-server 这类固定的词，提示词走标准输入）
      if (/\.ps1$/i.test(file)) return { file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file] };
      return { file: env.ComSpec || 'cmd.exe', args: ['/d', '/c', file] };
    }
    return { file, args: [] };
  }
  const e = new Error('找不到可运行的 Codex。请先安装（npm i -g @openai/codex）并登录；装了还报这个，在 PowerShell 里运行 (Get-Command codex).Source 看它在哪，再用 install.ps1 -Codex <那个路径> 安装。');
  e.code = 'ENOENT';
  throw e;
}

// npm / pnpm / nvm 的命令垫片：旁边的 node_modules 里有 codex.js，或者垫片里写着它的路径
export function shimTarget(file) {
  const dir = path.dirname(file);
  const near = path.join(dir, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
  if (fs.existsSync(near)) return near;
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch { return null; }
  for (const m of text.matchAll(/["']?([^"'\r\n]*?[\\/]@openai[\\/]codex[\\/]bin[\\/]codex\.js)/g)) {
    const raw = m[1].replace(/^.*?(%~?dp0%?|\$basedir)[\\/]?/i, '');
    const js = path.isAbsolute(raw) ? raw : path.resolve(dir, raw);
    if (fs.existsSync(js)) return js;
  }
  return null;
}

// Codex 桌面应用（Microsoft Store 包 OpenAI.Codex）里的 app\resources\codex.exe：WindowsApps 目录列不出来，问 PowerShell 要安装位置。
// 查一次大约一秒，记住结果；找不到再看 %LOCALAPPDATA%\OpenAI\Codex\bin 里应用下载的那份
let desktopCache;
function desktopCodex(env) {
  if (desktopCache === undefined) {
    desktopCache = [];
    try {
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        "Get-AppxPackage -Name 'OpenAI.Codex' | Sort-Object Version -Descending | ForEach-Object { $_.InstallLocation }"],
        { encoding: 'utf8', timeout: 15000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      for (const dir of out.split(/\r?\n/).map(s => s.trim()).filter(Boolean)) desktopCache.push(path.join(dir, 'app', 'resources', 'codex.exe'));
    } catch { /* 没装应用，或者 PowerShell 用不了 */ }
  }
  const local = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return [...desktopCache, path.join(local, 'OpenAI', 'Codex', 'bin', 'codex.exe')];
}

// VS Code（含 Cursor 等）的 Codex 插件自带的 codex.exe，取最新的一个
function vscodeCodex() {
  const out = [];
  for (const base of ['.vscode', '.cursor', '.windsurf'].map(d => path.join(os.homedir(), d, 'extensions'))) {
    let list = [];
    try { list = fs.readdirSync(base).filter(n => /^openai\.chatgpt-/i.test(n)).sort().reverse(); } catch { continue; }
    for (const ext of list) {
      const bin = path.join(base, ext, 'bin');
      let arch = [];
      try { arch = fs.readdirSync(bin).filter(n => /^windows/i.test(n)); } catch { continue; }
      for (const a of arch) out.push(path.join(bin, a, 'codex.exe'));
    }
  }
  return out;
}

export function spawnCodex(args, options = {}) {
  const command = codexCommand(options.env);
  return spawn(command.file, [...command.args, ...args], { ...options, windowsHide: true });
}

export function codexSync(args, options = {}) {
  const command = codexCommand(options.env);
  return execFileSync(command.file, [...command.args, ...args], { windowsHide: true, ...options });
}

const has = (find, env) => { try { find(env); return true; } catch { return false; } };
// 页面上的 AI 用哪个：choice（settings.json 的 backend 或环境变量 VIBE_LEARNING_BACKEND）写了 claude / codex 就用它；
// 没写就看装了哪个，两个都装了用 Claude Code。都没装返回 claude，提问时报「找不到命令」。
export function pickBackend(choice, env = process.env) {
  const c = String(choice ?? env.VIBE_LEARNING_BACKEND ?? '').trim().toLowerCase();
  if (c === 'claude' || c === 'codex') return c;
  if (has(claudeCommand, env)) return 'claude';
  if (has(codexCommand, env)) return 'codex';
  return 'claude';
}
export const backendsFound = (env = process.env) => ({ claude: has(claudeCommand, env), codex: has(codexCommand, env) });

// Windows 上 kill 只关掉外层的 node，codex 本体会留下：连子进程一起关
export function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
  } else child.kill('SIGTERM');
}

const isolationCache = new Map();
export function claudeEnvironment(base = process.env) {
  const env = { ...base };
  // 隔离个人指令的同时保留原有连接配置；凭据只留在内存，不写入项目或启动入口。
  const dir = base.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  let configured;
  try { configured = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8').replace(/^\uFEFF/, '')).env; } catch { return env; }
  const connectionKeys = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_GIT_BASH_PATH', 'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY'];
  for (const key of connectionKeys) {
    if (env[key] === undefined && typeof configured?.[key] === 'string') env[key] = configured[key];
  }
  return env;
}

export function claudeIsolationArgs(env = process.env) {
  const command = claudeCommand(env);
  const key = JSON.stringify(command);
  if (isolationCache.has(key)) return isolationCache.get(key);
  const help = claudeSync(['--help'], { env, encoding:'utf8', timeout:15000 });
  let args;
  if (help.includes('--safe-mode')) args = ['--safe-mode'];
  else {
    for (const flag of ['--setting-sources', '--disable-slash-commands', '--settings']) {
      if (!help.includes(flag)) throw new Error('Claude Code 版本过旧，请更新后重试（缺少 ' + flag + '）。');
    }
    args = ['--setting-sources', '', '--disable-slash-commands', '--settings', JSON.stringify({disableAllHooks:true, autoMemoryEnabled:false, claudeMdExcludes:['**']})];
  }
  isolationCache.set(key, args);
  return args;
}

export function openBrowser(url) {
  if (process.env.VIBE_LEARNING_NO_OPEN) return;
  if (process.platform === 'win32') {
    // 只接受本机学习页；用 EncodedCommand 传入，避开 cmd 的 &、% 等展开规则。
    const u = new URL(url);
    if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw new Error('只打开本机学习页');
    const command = 'Start-Process -FilePath ' + "'" + url.replaceAll("'", "''") + "'";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { windowsHide: true }, e => { if (e) console.error('请手动打开：' + url); });
  } else {
    execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], e => { if (e) console.error('请手动打开：' + url); });
  }
}

export function findBrowser() {
  return [process.env.CHROME,
    ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap(d => [path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].filter(Boolean).find(f => fs.existsSync(f));
}

// 安装时：VIBE_LEARNING_BACKEND（install.ps1 -Backend）写了就记进数据目录的 settings.json 的 backend；返回之后用哪个
export function saveBackendChoice(dataDir, found = backendsFound(), env = process.env) {
  const file = path.join(dataDir, 'settings.json');
  let s = {};
  try { s = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) || {}; } catch { /* 没有 */ }
  const want = String(env.VIBE_LEARNING_BACKEND ?? '').trim().toLowerCase();
  if (want === 'claude' || want === 'codex') {
    s.backend = want;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
  }
  const chosen = s.backend === 'claude' || s.backend === 'codex' ? s.backend : found.claude ? 'claude' : found.codex ? 'codex' : 'claude';
  if (!found[chosen]) console.warn(`提醒：选了 ${chosen === 'codex' ? 'Codex' : 'Claude Code'}，但这台电脑上找不到它的命令。`);
  else if (found.claude && found.codex && !(s.backend === 'claude' || s.backend === 'codex')) {
    console.log('Claude Code 和 Codex 都装了，页面上的 AI 默认用 Claude Code。想用 Codex：重新安装时加 -Backend codex，或在数据目录的 settings.json 里写 "backend": "codex"。');
  }
  return chosen;
}
