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
  if (!override && win) candidates.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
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

// Codex：npm 装的是 codex.cmd（Windows）或 codex（软链），真正的入口是 @openai/codex/bin/codex.js；也认独立安装的 codex.exe。
export function codexCommand(env = process.env) {
  const win = process.platform === 'win32';
  const override = env.VIBE_LEARNING_CODEX;
  const dirs = (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean);
  const candidates = override ? [override] : dirs.flatMap(d => win
    ? [path.join(d, 'codex.exe'), path.join(d, 'codex.cmd')]
    : [path.join(d, 'codex')]);
  for (const file of candidates) {
    try { if (!fs.statSync(file).isFile()) continue; } catch { continue; }
    if (/\.js$/i.test(file)) return { file: process.execPath, args: [file] };
    if (win && /\.(cmd|bat)$/i.test(file)) {
      const js = path.join(path.dirname(file), 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
      if (fs.existsSync(js)) return { file: process.execPath, args: [js] };
      continue;
    }
    return { file, args: [] };
  }
  const e = new Error('找不到可运行的 Codex。请先安装（npm i -g @openai/codex）并登录，或用 VIBE_LEARNING_CODEX 指定 codex 的完整路径。');
  e.code = 'ENOENT';
  throw e;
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
