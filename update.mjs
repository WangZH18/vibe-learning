#!/usr/bin/env node
// 更新 Vibe Learning：把最新版直接装进现在这个程序文件夹，不用删旧的、不用解压、不用改名。
//   node update.mjs              自己找最新版（见下）
//   node update.mjs <ZIP 或文件夹>  用你下好的这个
//   node update.mjs --force      版本一样也重装一遍
// Windows 上双击程序文件夹里的「更新 Vibe Learning」快捷方式，就是运行它。
//
// 最新版从哪来，按顺序：
//   1. 程序文件夹是 git 克隆的（有 .git，电脑上有 git）：git pull
//   2. 命令里给了 ZIP 或文件夹：用它
//   3. 直接下载 GitHub 上的 ZIP（仓库公开时能成）
//   4. 下载文件夹里十分钟内下好的 vibe-learning*.zip；没有就用浏览器打开下载地址（仓库私有时，浏览器里登录着
//      GitHub 就能下），等它下好
// 学习记录、data-home.txt、启动入口、local/、work/ 都不动。上一版有、新版删掉了的文件，照 .vl-files 删掉。
// 装好后重新运行 setup.mjs（重做启动入口、重新登记 skill），服务原来开着就重启。
//
// 测试用的环境变量：VIBE_LEARNING_REPO（owner/name）、VIBE_LEARNING_DOWNLOADS（下载文件夹）、
// VIBE_LEARNING_NO_DOWNLOAD（不直接下载）、VIBE_LEARNING_NO_SETUP（不运行 setup.mjs）、VIBE_LEARNING_WAIT（等浏览器下载的秒数）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = process.env.VIBE_LEARNING_REPO || 'WangZH18/vibe-learning';
export const MANIFEST = '.vl-files';
export const VERSION_FILE = '.vl-version';
// 程序文件夹里这些不是程序本身，更新不碰
const KEEP = /^(data-home\.txt|data|work|local|node_modules|\.git|\.vl-[^/]*|Start Vibe Learning\.ps1|Update Vibe Learning\.ps1|[^/]*\.lnk|Vibe Learning\.vbs)(\/|$)/;

// ---------- 读 ZIP（只用 Node 自带的 zlib）----------
// 返回 { comment, files: Map<相对路径, Buffer> }；GitHub 的 ZIP 外面包着一层「仓库名-分支名/」，去掉它。
// GitHub 把提交号写在 ZIP 的注释里，拿来当版本号。
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('不是 ZIP 文件');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const comment = buf.toString('utf8', eocd + 22, eocd + 22 + buf.readUInt16LE(eocd + 20)).trim();
  const raw = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP 目录坏了');
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const skip = nameLen + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + skip;
    if (name.endsWith('/')) continue;
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('ZIP 文件坏了：' + name);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error('ZIP 用了不认识的压缩方式：' + name);
    raw.push([name.replaceAll('\\', '/'), method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data)]);
  }
  // 去掉最外层的那一个文件夹
  const tops = new Set(raw.map(([n]) => n.split('/')[0]));
  const strip = tops.size === 1 && raw.every(([n]) => n.includes('/'));
  const files = new Map();
  for (const [name, data] of raw) {
    const rel = strip ? name.slice(name.indexOf('/') + 1) : name;
    if (!safeRel(rel)) throw new Error('ZIP 里有不安全的路径：' + name);
    files.set(rel, data);
  }
  return { comment: /^[0-9a-f]{40}$/.test(comment) ? comment : '', files };
}

const safeRel = (rel) => rel && !path.isAbsolute(rel) && !/^[A-Za-z]:/.test(rel) && !rel.split('/').some((s) => s === '..' || s === '');

// 一个解压好的文件夹，读成同样的样子
export function readFolder(dir) {
  const files = new Map();
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (KEEP.test(r)) continue;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile()) files.set(r, fs.readFileSync(path.join(d, e.name)));
    }
  };
  walk(dir, '');
  // 选的是外面那层（里面只有一个 vibe-learning-main 文件夹）也行
  if (!files.has('serve.mjs')) {
    const subs = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
    if (subs.length === 1) return readFolder(path.join(dir, subs[0].name));
  }
  return { comment: '', files };
}

export function looksLikeVibeLearning(files) {
  return files.has('serve.mjs') && files.has('SKILL.md') && files.has('update.mjs');
}

// ---------- 装进程序文件夹 ----------
// 返回 { written, removed }
export function applyFiles(appDir, files, version = '') {
  if (!looksLikeVibeLearning(files)) throw new Error('这不是 Vibe Learning 的程序（里面没有 serve.mjs、SKILL.md、update.mjs）');
  const names = [...files.keys()].filter((n) => !KEEP.test(n)).sort();
  let written = 0;
  for (const rel of names) {
    const dest = path.join(appDir, ...rel.split('/'));
    const data = files.get(rel);
    let old = null;
    try { old = fs.readFileSync(dest); } catch { /* 新文件 */ }
    if (old && old.equals(data)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
    written++;
  }
  // 上一版装的、新版没有了的文件：删掉（只删 .vl-files 里记着的，别的不认识的不碰）
  const keep = new Set(names);
  let removed = 0;
  for (const rel of readManifest(appDir)) {
    if (keep.has(rel) || KEEP.test(rel) || !safeRel(rel)) continue;
    const dest = path.join(appDir, ...rel.split('/'));
    try { fs.rmSync(dest); removed++; } catch { continue; }
    // 删空了的文件夹也删掉
    for (let d = path.dirname(dest); d !== appDir && d.startsWith(appDir); d = path.dirname(d)) {
      try { fs.rmdirSync(d); } catch { break; }
    }
  }
  fs.writeFileSync(path.join(appDir, MANIFEST), names.join('\n') + '\n');
  if (version) fs.writeFileSync(path.join(appDir, VERSION_FILE), version + '\n');
  return { written, removed };
}

function readManifest(appDir) {
  try { return fs.readFileSync(path.join(appDir, MANIFEST), 'utf8').split(/\r?\n/).filter(Boolean); } catch { return []; }
}
export function installedVersion(appDir) {
  try { return fs.readFileSync(path.join(appDir, VERSION_FILE), 'utf8').trim(); } catch { return ''; }
}

// ---------- 找下载好的 ZIP ----------
export function downloadsDirs(env = process.env) {
  if (env.VIBE_LEARNING_DOWNLOADS) return [env.VIBE_LEARNING_DOWNLOADS];
  const dirs = [];
  if (process.platform === 'win32') {
    // 「下载」文件夹可能被挪到别的盘，以注册表里写的为准
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', '{374DE290-123F-4565-9164-39C4925E467B}'], { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/);
      if (m) dirs.push(m[1].trim().replace(/%([^%]+)%/g, (all, k) => env[k] ?? env[Object.keys(env).find((x) => x.toUpperCase() === k.toUpperCase())] ?? all));
    } catch { /* 用默认的 */ }
  }
  dirs.push(path.join(os.homedir(), 'Downloads'));
  return [...new Set(dirs)].filter((d) => fs.existsSync(d));
}

// 下载文件夹里最新的 vibe-learning*.zip（since 之后改过的）
export function newestZip(dirs, since = 0) {
  let best = null;
  for (const d of dirs) {
    let names = [];
    try { names = fs.readdirSync(d); } catch { continue; }
    for (const n of names) {
      if (!/^vibe-learning.*\.zip$/i.test(n)) continue;
      const f = path.join(d, n);
      try {
        const st = fs.statSync(f);
        if (st.isFile() && st.mtimeMs > since && (!best || st.mtimeMs > best.mtimeMs)) best = { file: f, mtimeMs: st.mtimeMs, size: st.size };
      } catch { /* 正在写 */ }
    }
  }
  return best;
}

const zipUrl = () => `https://github.com/${REPO}/archive/refs/heads/main.zip`;

async function tryDownload() {
  if (process.env.VIBE_LEARNING_NO_DOWNLOAD) return null;
  try {
    const r = await fetch(zipUrl(), { signal: AbortSignal.timeout(30000), redirect: 'follow' });
    if (!r.ok) return null; // 私有仓库：404
    const buf = Buffer.from(await r.arrayBuffer());
    const z = readZip(buf);
    return looksLikeVibeLearning(z.files) ? z : null;
  } catch { return null; }
}

function openInBrowser(url) {
  if (process.platform === 'win32') {
    const command = "Start-Process -FilePath '" + url.replaceAll("'", "''") + "'";
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { windowsHide: true }, () => {});
  } else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], () => {});
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 等浏览器把 ZIP 下好：出现新的 vibe-learning*.zip、大小不再变、能读开
async function waitForZip(dirs, since, seconds) {
  let last = null;
  for (let t = 0; t < seconds; t++) {
    await sleep(1000);
    const z = newestZip(dirs, since);
    if (z && last && z.file === last.file && z.size === last.size && z.size > 0) {
      try { return { file: z.file, zip: readZip(fs.readFileSync(z.file)) }; } catch { /* 还没写完 */ }
    }
    last = z;
  }
  return null;
}

// ---------- 服务、启动入口 ----------
function runNode(args, env) {
  return spawnSync(process.execPath, args, { cwd: HERE, env, stdio: 'inherit', windowsHide: true }).status;
}

async function serviceRunning() {
  const port = Number(process.env.VIBE_LEARNING_PORT || process.env.VISUAL_LEARNING_PORT) || 4178;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/__vl`, { signal: AbortSignal.timeout(800) });
    return (await r.json())?.app === 'vibe-learning';
  } catch { return false; }
}

// 上次安装时记下的设置（Windows 的启动入口里写着 $env:VIBE_LEARNING_CODEX = '…' 这样的行），重做入口时照用
export function launcherEnv(appDir) {
  const env = {};
  let text = '';
  try { text = fs.readFileSync(path.join(appDir, 'Start Vibe Learning.ps1'), 'utf8'); } catch { return env; }
  for (const m of text.matchAll(/^\$env:([A-Z_]+) = '((?:[^']|'')*)'\r?$/gm)) env[m[1]] = m[2].replaceAll("''", "'");
  return env;
}

// ---------- 主流程 ----------
async function main(args) {
  const force = args.includes('--force');
  const given = args.find((a) => !a.startsWith('--'));
  const appDir = HERE;
  const before = installedVersion(appDir);
  let version = '';
  let from = '';

  if (!given && fs.existsSync(path.join(appDir, '.git')) && hasGit()) {
    console.log('程序文件夹是 git 克隆的，用 git 拉最新版……');
    const r = spawnSync('git', ['-C', appDir, 'pull', '--ff-only'], { stdio: 'inherit', windowsHide: true });
    if (r.status !== 0) throw new Error('git pull 没成功：程序文件夹里的文件可能改过。用 git 自己合并一下，或者把它挪走再装。');
    version = execFileSync('git', ['-C', appDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    from = 'git';
  } else {
    let zip = null;
    if (given) {
      const p = path.resolve(given.replace(/^"|"$/g, ''));
      if (!fs.existsSync(p)) throw new Error('找不到：' + p);
      zip = fs.statSync(p).isDirectory() ? readFolder(p) : readZip(fs.readFileSync(p));
      from = p;
    }
    if (!zip) {
      console.log('先试试直接从 GitHub 下载……');
      zip = await tryDownload();
      if (zip) from = zipUrl();
    }
    if (!zip) {
      const dirs = downloadsDirs();
      const recent = newestZip(dirs, Date.now() - 10 * 60 * 1000);
      if (recent) {
        zip = readZip(fs.readFileSync(recent.file));
        from = recent.file;
      } else {
        if (!dirs.length) throw new Error('找不到「下载」文件夹。自己下载 ' + zipUrl() + '，再运行：node update.mjs <下好的 ZIP>');
        const since = Date.now();
        openInBrowser(zipUrl());
        const wait = Number(process.env.VIBE_LEARNING_WAIT) || 600;
        console.log(`仓库是私有的，用浏览器下载：已经打开 ${zipUrl()}\n浏览器里登录着 GitHub 就会直接下载（没登录先登录）。下好以后这里会自己接着装，最多等 ${Math.max(1, Math.round(wait / 60))} 分钟……`);
        const got = await waitForZip(dirs, since, wait);
        if (!got) throw new Error('没等到下载好的 ZIP。下好以后运行：node update.mjs <下好的 ZIP>');
        zip = got.zip;
        from = got.file;
      }
    }
    if (!looksLikeVibeLearning(zip.files)) throw new Error(from + ' 不是 Vibe Learning 的新版（里面没有 serve.mjs、SKILL.md、update.mjs）');
    version = zip.comment;
    if (version && version === before && !force) {
      console.log(`已经是最新版了（${version.slice(0, 7)}）。想重装一遍：node update.mjs --force`);
      return;
    }
    const running = await serviceRunning();
    if (running) runNode([path.join(appDir, 'serve.mjs'), 'stop'], process.env);
    const r = applyFiles(appDir, zip.files, version);
    console.log(`从 ${from} 装好了：改了 ${r.written} 个文件` + (r.removed ? `，删了 ${r.removed} 个新版不要的` : '') + '。');
    finish(appDir, running);
    if (version) console.log(`版本：${before ? before.slice(0, 7) + ' → ' : ''}${version.slice(0, 7)}`);
    return;
  }
  const running = await serviceRunning();
  if (running) runNode([path.join(appDir, 'serve.mjs'), 'stop'], process.env);
  finish(appDir, running);
  console.log(`版本：${before && before !== version ? before.slice(0, 7) + ' → ' : ''}${version.slice(0, 7)}`);
  if (version) fs.writeFileSync(path.join(appDir, VERSION_FILE), version + '\n');
}

// 重做启动入口、重新登记 skill（用新版的 setup.mjs，另起一个进程跑），服务原来开着就重新打开
function finish(appDir, wasRunning) {
  const env = { ...launcherEnv(appDir), ...process.env, VIBE_LEARNING_NO_OPEN: '1' };
  if (!process.env.VIBE_LEARNING_NO_SETUP) {
    if (runNode([path.join(appDir, 'setup.mjs')], env) !== 0) console.error('重做启动入口时出了问题，看上面的提示；程序本身已经更新好了。');
  }
  if (wasRunning) runNode([path.join(appDir, 'serve.mjs')], { ...env, VIBE_LEARNING_NO_OPEN: process.env.VIBE_LEARNING_NO_OPEN ?? '' });
  console.log('学习记录、设置都没动。');
}

function hasGit() {
  try { execFileSync('git', ['--version'], { stdio: 'ignore', windowsHide: true }); return true; } catch { return false; }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main(process.argv.slice(2)).catch((e) => {
    console.error('✗ 没更新成：' + e.message);
    process.exitCode = 1;
  });
}
