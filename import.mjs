// 导入学习者自己的资料：他的项目文件夹、论文 PDF、笔记、代码。
// - 文件夹只记路径，不复制、不改；页面上的 AI 去读（serve.mjs 的 sourceDirs）
// - 上传的文件存进项目的 uploads/
// - PDF 转成文字存进项目的 pdf-text/：Codex 读不了 PDF，Claude Code 读文字也比一页页看图快。公式会乱，要看原样还得读 PDF
// - 「选文件夹」：在这台电脑上弹出系统自己的选文件夹窗口（浏览器拿不到文件夹的完整路径）
// 也是命令行：node import.mjs pdf <PDF> <输出.md>，serve.mjs 用它在子进程里转 PDF，不卡住服务
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 扫文件夹时跳过的：版本库、依赖、缓存、虚拟环境、编译产物
export const SKIP_DIRS = new Set(['.git', '.svn', '.hg', 'node_modules', '__pycache__', '.venv', 'venv', 'env', '.env', '.idea', '.vscode', '.ipynb_checkpoints', '.pytest_cache', '.mypy_cache', '.tox', 'dist', 'build', 'target', '.next', '.cache', 'site-packages']);
export const MAX_UPLOAD = 200 * 1024 * 1024; // 一个文件最大 200 MB
const MAX_PDFS = 60; // 一个项目最多转这么多个 PDF
const MAX_PAGES = 500;

// ---------- 路径 ----------
// 上传时浏览器给的相对路径（可能带文件夹）：去掉 .. 和 Windows 文件名里不能有的字符，最多 8 层
export function safeRel(name) {
  const parts = String(name ?? '').split(/[\\/]+/)
    .map((s) => s.replace(/[\u0000-\u001f<>:"|?*]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 120))
    .filter((s) => s && s !== '.' && s !== '..');
  if (!parts.length || parts.length > 8) return null;
  // Windows 的保留名（CON、NUL、COM1 等）不能当文件名
  return parts.map((s) => (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s) ? '_' + s : s)).join('/');
}

// 学习者给的文件夹路径：去掉复制路径时带的引号，~ 换成主目录；存在才算
export function cleanFolder(p) {
  let s = String(p ?? '').trim().replace(/^["']+|["']+$/g, '').trim();
  if (!s) return null;
  s = s.replace(/^~(?=[\\/]|$)/, os.homedir());
  if (!path.isAbsolute(s)) return null;
  s = path.resolve(s);
  try { return fs.statSync(s).isDirectory() || fs.statSync(s).isFile() ? s : null; } catch { return null; }
}

// ---------- 上传 ----------
// 把请求体原样存进 <项目>/uploads/<相对路径>，超过 MAX_UPLOAD 就停
export function saveUpload(req, dir, rel) {
  return new Promise((resolve) => {
    const safe = safeRel(rel);
    if (!safe) { req.resume(); return resolve({ error: 'name' }); }
    const to = path.join(dir, 'uploads', ...safe.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const tmp = to + '.part';
    const out = fs.createWriteStream(tmp);
    let size = 0;
    let failed = null;
    const fail = (code) => {
      if (failed) return;
      failed = code;
      req.unpipe(out);
      req.resume();
      out.destroy();
      fs.rm(tmp, { force: true }, () => resolve({ error: code }));
    };
    req.on('data', (c) => { size += c.length; if (size > MAX_UPLOAD) fail('too_large'); });
    req.on('aborted', () => fail('aborted'));
    out.on('error', () => fail('write'));
    out.on('finish', () => {
      if (failed) return;
      try { fs.renameSync(tmp, to); } catch { return fail('write'); }
      resolve({ name: safe, size });
    });
    req.pipe(out);
  });
}

// ---------- PDF 转文字 ----------
// 项目里要转的 PDF：uploads/ 里的，和 sources 里文件夹下的（不进 SKIP_DIRS）。
// 返回 [{ pdf: 绝对路径, out: pdf-text/ 下的 .md }]
export function pdfJobs(dir, sources) {
  const jobs = [];
  const add = (pdf, rel) => { if (jobs.length < MAX_PDFS) jobs.push({ pdf, out: path.join(dir, 'pdf-text', ...rel.split('/')) + '.md' }); };
  let seen = 0; // 最多看这么多个文件和文件夹，选了整个盘也不会卡住
  const walk = (base, d, prefix, depth) => {
    if (depth > 8 || jobs.length >= MAX_PDFS || seen > 20000) return;
    let names = [];
    try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    seen += names.length;
    for (const e of names.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.') && e.name !== '.') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(base, p, prefix, depth + 1); }
      else if (e.isFile() && /\.pdf$/i.test(e.name)) add(p, prefix + path.relative(base, p).split(path.sep).join('/'));
    }
  };
  const up = path.join(dir, 'uploads');
  walk(up, up, 'uploads/', 0);
  const used = new Set(['uploads']);
  for (const s of sources) {
    let st;
    try { st = fs.statSync(s); } catch { continue; }
    // 同名的文件夹（比如两个都叫 code）加个序号分开
    let name = safeRel(path.basename(s)) || 'source';
    for (let i = 2; used.has(name.toLowerCase()); i++) name = safeRel(path.basename(s)) + '-' + i;
    used.add(name.toLowerCase());
    if (st.isDirectory()) walk(s, s, name + '/', 0);
    else if (/\.pdf$/i.test(s)) add(s, name);
  }
  return jobs;
}

// 转好的比 PDF 新，就不用再转
const fresh = (job) => { try { return fs.statSync(job.out).mtimeMs >= fs.statSync(job.pdf).mtimeMs; } catch { return false; } };

// 把项目里没转过的 PDF 都转成文字，一个一个在子进程里转。同一个项目同时只跑一轮
const SYNCING = new Map();
export function syncPdfText(dir, sources) {
  if (SYNCING.has(dir)) return SYNCING.get(dir);
  const p = (async () => {
    const done = [];
    for (const job of pdfJobs(dir, sources)) {
      if (!fresh(job)) {
        const r = await convertInChild(job.pdf, job.out);
        if (!r.ok) { console.error(new Date().toISOString(), 'PDF 转文字没成', job.pdf, r.message ?? ''); continue; }
      }
      done.push(job.out);
    }
    return done;
  })().finally(() => SYNCING.delete(dir));
  SYNCING.set(dir, p);
  return p;
}

function convertInChild(pdf, out) {
  return new Promise((resolve) => {
    let err = '';
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'pdf', pdf, out], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', (b) => { err = (err + b).slice(-2000); });
    const timer = setTimeout(() => child.kill(), 5 * 60 * 1000);
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, message: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); resolve(code === 0 ? { ok: true } : { ok: false, message: err.replace(/Warning: Cannot polyfill[^\n]*\n?/g, '').trim() }); });
  });
}

// 一个 PDF 变成 Markdown：每页一个「## 第 n 页」，同一行的字拼在一起
export async function pdfToText(file) {
  const lib = path.join(HERE, 'vendor', 'pdfjs');
  const pdfjs = await import(pathToFileURL(path.join(lib, 'pdf.min.mjs')).href);
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(path.join(lib, 'pdf.worker.min.mjs')).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
  const pages = [];
  const n = Math.min(doc.numPages, MAX_PAGES);
  for (let i = 1; i <= n; i++) {
    const page = await doc.getPage(i);
    const { items } = await page.getTextContent();
    const lines = [];
    let cur = null;
    for (const it of items) {
      if (typeof it.str !== 'string') continue;
      const y = it.transform[5];
      const h = Math.abs(it.transform[3]) || it.height || 10;
      // 上下差不到大半个字高算同一行（上标、下标也并进来）
      if (cur && (!it.str || Math.abs(y - cur.y) < Math.max(h, cur.h) * 0.7)) cur.t += it.str;
      else lines.push((cur = { y, h, t: it.str }));
      if (it.hasEOL) cur = null;
    }
    const text = lines.map((l) => l.t.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    pages.push('## 第 ' + i + ' 页\n\n' + (text || '（这一页没有文字，可能是图或扫描件）'));
    page.cleanup();
  }
  await doc.destroy();
  const more = doc.numPages > n ? '\n\n（后面还有 ' + (doc.numPages - n) + ' 页没转）' : '';
  return { pages: doc.numPages, text: pages.join('\n\n') + more };
}

async function pdfCommand(file, out) {
  const { pages, text } = await pdfToText(file);
  const head = '> 由 PDF 转出的文字，共 ' + pages + ' 页。原文件：' + file + '\n> 公式、表格、上下标在这里会乱；要看公式原样，读 PDF 本身。\n\n';
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out + '.tmp', head + text);
  fs.renameSync(out + '.tmp', out);
}

// ---------- 选文件夹 ----------
// 在这台电脑上弹出系统的选文件夹窗口。返回 { path } 或 { cancelled: true } 或 { error }
export function pickFolder(platform = process.platform) {
  const run = (file, args, opts = {}) => new Promise((resolve) => {
    execFile(file, args, { encoding: 'utf8', timeout: 10 * 60 * 1000, maxBuffer: 1 << 20, ...opts }, (e, stdout) => {
      if (e && e.code === 'ENOENT') return resolve({ error: 'no_picker' });
      const p = String(stdout ?? '').trim().split(/\r?\n/).pop()?.trim();
      if (p) return resolve({ path: p });
      resolve(e && e.code !== 1 && !e.killed ? { error: 'picker', message: e.message } : { cancelled: true });
    });
  });
  if (platform === 'win32') {
    // 窗口挂在一个置顶的隐形窗体上，不会被浏览器挡在后面；输出用 UTF-8，中文路径不乱
    const script = [
      'Add-Type -AssemblyName System.Windows.Forms',
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
      '$owner = New-Object System.Windows.Forms.Form',
      '$owner.TopMost = $true; $owner.ShowInTaskbar = $false; $owner.Opacity = 0; $owner.StartPosition = "CenterScreen"',
      // 隐藏启动时，第一个显示的窗口会被系统藏起来：让这个看不见的窗体先占掉，选文件夹的窗口才显示得出来
      '$owner.Show(); $owner.Activate()',
      '$d = New-Object System.Windows.Forms.FolderBrowserDialog',
      '$d.Description = "选一个要讲解的文件夹（项目、论文、笔记）"',
      '$d.ShowNewFolderButton = $false',
      'if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Out.Write($d.SelectedPath) }',
      '$owner.Close()',
    ].join('\n');
    // windowsHide 只藏 PowerShell 的黑框；不用 -WindowStyle Hidden，在终端里跑服务时它会把终端也藏掉
    return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true });
  }
  if (platform === 'darwin') {
    return run('osascript', ['-e', 'POSIX path of (choose folder with prompt "选一个要讲解的文件夹（项目、论文、笔记）")']);
  }
  return run('zenity', ['--file-selection', '--directory', '--title=选一个要讲解的文件夹']).then((r) => (r.error === 'no_picker' ? run('kdialog', ['--getexistingdirectory', os.homedir()]) : r));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) && process.argv[2] === 'pdf') {
  try { await pdfCommand(process.argv[3], process.argv[4]); } catch (e) { console.error(e?.message || e); process.exit(1); }
}
