// 学习页右边的侧栏：看学习者导入的资料（论文原文、代码文件夹、AI 整理的笔记）。只读，只在这些地方里读
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SKIP_DIRS } from './import.mjs';

// 能当文字预览的（代码、笔记、数据）。别的二进制文件不预览
const TEXT = /\.(md|markdown|txt|rst|py|pyi|ipynb|js|mjs|cjs|ts|tsx|jsx|json|jsonc|yaml|yml|toml|ini|cfg|conf|env\.example|csv|tsv|tex|bib|sty|cls|r|jl|m|mat\.txt|c|h|cc|cpp|hpp|cu|cs|java|kt|scala|go|rs|rb|php|pl|lua|swift|sh|bash|zsh|ps1|bat|cmd|sql|html|htm|css|scss|less|xml|svg|vue|svelte|gitignore|dockerfile|makefile|cmake|gradle|log|lp|mps|dat|out)$/i;
const NAMED_TEXT = /^(readme|license|makefile|dockerfile|requirements|pipfile|gemfile|procfile)([._-].*)?$/i;
// 图片和 PDF 原样给。SVG 里能带脚本，当文字给，不当图
const TYPES = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const MAX_TEXT = 1024 * 1024;
const MAX_LIST = 1000;

const home = (p) => p.replace(/^~(?=[\\/]|$)/, os.homedir());
const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
const inside = (p, root) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

// 侧栏的根：传上来的文件（uploads/）、导入的文件夹和文件（sources 里的本机路径）、AI 整理的笔记（files/）
export function sourceRoots(dir, topic) {
  const out = [];
  const add = (p, name) => {
    let st;
    try { st = fs.statSync(p); } catch { return; }
    if (out.some((r) => r.path === p)) return;
    out.push({ path: p, name, dir: st.isDirectory() });
  };
  add(path.join(dir, 'uploads'), '传上来的文件');
  for (const s of Array.isArray(topic?.sources) ? topic.sources : []) {
    if (typeof s?.path !== 'string') continue;
    const p = path.resolve(dir, home(s.path));
    if (inside(p, dir)) continue; // 项目自己的 uploads/、pdf-text/ 上面已经有了，或者不给看
    add(p, path.basename(p.replace(/[\\/]+$/, '')) || p);
  }
  const files = path.join(dir, 'files');
  try { if (fs.readdirSync(files).some((n) => !n.startsWith('.'))) add(files, 'AI 整理的笔记'); } catch { /* 还没有 */ }
  return out;
}

// 这个路径在不在侧栏的根里（跟着符号链接走到真实位置再比）。相对路径按项目文件夹算
export function allowedSource(dir, topic, p) {
  if (typeof p !== 'string' || !p.trim() || p.includes('\0')) return null;
  const abs = path.resolve(dir, home(p.trim()));
  const r = real(abs);
  for (const root of sourceRoots(dir, topic)) {
    const rr = real(root.path);
    if (root.dir ? inside(r, rr) : r === rr) return abs;
  }
  return null;
}

// 一层目录：文件夹在前；隐藏的、依赖和缓存文件夹不列
export function listSource(p) {
  let ents = [];
  try { ents = fs.readdirSync(p, { withFileTypes: true }); } catch { return null; }
  const out = [];
  for (const e of ents) {
    if (e.name.startsWith('.')) continue;
    let dir = e.isDirectory();
    if (e.isSymbolicLink()) { try { dir = fs.statSync(path.join(p, e.name)).isDirectory(); } catch { continue; } }
    if (dir && SKIP_DIRS.has(e.name)) continue;
    out.push({ name: e.name, dir });
  }
  out.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name, 'zh-CN', { numeric: true }) : a.dir ? -1 : 1));
  return { items: out.slice(0, MAX_LIST), more: Math.max(0, out.length - MAX_LIST) };
}

// 第一篇 PDF：先找传上来的，再找导入的文件夹，只往下找两层
export function firstPdf(roots) {
  const walk = (p, depth) => {
    let ents = [];
    try { ents = fs.readdirSync(p, { withFileTypes: true }); } catch { return ''; }
    ents.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    const f = ents.find((e) => e.isFile() && /\.pdf$/i.test(e.name));
    if (f) return path.join(p, f.name);
    if (depth <= 0) return '';
    for (const e of ents) if (e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) { const r = walk(path.join(p, e.name), depth - 1); if (r) return r; }
    return '';
  };
  for (const r of roots) {
    if (!r.dir) { if (/\.pdf$/i.test(r.path)) return r.path; continue; }
    if (r.name === 'AI 整理的笔记') continue;
    const p = walk(r.path, 2);
    if (p) return p;
  }
  return '';
}

// 给页面一个文件：PDF、图片原样给（PDF 用浏览器自带的阅读器看）；代码和笔记当纯文字给，最多 1MB
export function sendSource(req, res, p) {
  let st;
  try { st = fs.statSync(p); } catch { return fail(res, 404); }
  if (!st.isFile()) return fail(res, 400);
  const ext = path.extname(p).toLowerCase();
  const head = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' };
  if (TYPES[ext]) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? '').trim());
    if (m && (m[1] || m[2])) {
      const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
      const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (start > end || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...head, 'Content-Type': TYPES[ext], 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes' });
      return fs.createReadStream(p, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...head, 'Content-Type': TYPES[ext], 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
    return fs.createReadStream(p).pipe(res);
  }
  if (!TEXT.test(p) && !NAMED_TEXT.test(path.basename(p))) return fail(res, 415);
  const fd = fs.openSync(p, 'r');
  const buf = Buffer.alloc(Math.min(st.size, MAX_TEXT));
  try { fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); }
  res.writeHead(200, { ...head, 'Content-Type': 'text/plain; charset=utf-8', 'Content-Security-Policy': "sandbox; default-src 'none'", ...(st.size > MAX_TEXT ? { 'X-VL-Truncated': String(st.size) } : {}) });
  res.end(buf);
}
function fail(res, code) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: code === 415 ? 'type' : code === 404 ? 'not_found' : 'path' }));
}
