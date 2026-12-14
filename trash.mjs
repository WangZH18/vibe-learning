// 回收站：数据目录下的 _deleted/。首页删的项目、学习页删的备注都先挪到这里，不真删；
// 挪进来超过 30 天的，服务启动时（之后每 12 小时）永久删掉。只动 _deleted/ 下面的东西。
import fs from 'node:fs';
import path from 'node:path';

export const TRASH = '_deleted';
export const KEEP_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
// 挪进来时起的名字开头：<年>-<月>-<日>-<时分秒>-
const STAMP = /^(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})-/;

// 挪进回收站时名字前面加的日期时间（本机时间），比如 2026-12-14-153005
export function trashStamp(d = new Date()) {
  const p2 = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
}

// 这一项是什么时候挪进来的（毫秒）。名字开头有日期时间就用它；
// 没有的（旧版放进来的 <项目>-备注/，里面陆续挪进过好几条），取它和里面所有东西最晚的修改时间：
// 每挪进一个文件，它所在文件夹的修改时间就会更新，所以这个时间不会早于最后一次挪进来，只会晚删、不会早删
export function trashedAt(file) {
  const m = STAMP.exec(path.basename(file));
  if (m) {
    const t = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
    if (Number.isFinite(t)) return t;
  }
  return newest(file);
}

function newest(file) {
  let st;
  try { st = fs.lstatSync(file); } catch { return Date.now(); }
  let t = st.mtimeMs;
  if (st.isDirectory()) {
    let names = [];
    try { names = fs.readdirSync(file); } catch { return Date.now(); } // 读不了就当刚放进来，不删
    for (const n of names) t = Math.max(t, newest(path.join(file, n)));
  }
  return t;
}

// 永久删掉回收站里挪进来超过 days 天的。返回删掉的名字
export function cleanTrash(root, { days = KEEP_DAYS, now = Date.now() } = {}) {
  const bin = path.join(root, TRASH);
  let names;
  try {
    if (!fs.lstatSync(bin).isDirectory()) return []; // 回收站本身是个链接或文件：不碰
    names = fs.readdirSync(bin);
  } catch { return []; }
  const gone = [];
  for (const n of names) {
    const f = path.join(bin, n);
    if (now - trashedAt(f) <= days * DAY) continue;
    try {
      // 是符号链接就只删链接本身，不进到它指向的地方
      fs.rmSync(f, { recursive: true, force: true, maxRetries: 3 });
      gone.push(n);
    } catch (e) {
      console.error(new Date().toISOString(), '回收站清理', n, e.message);
    }
  }
  return gone;
}

// ---------- 首页上的回收站：列出来、恢复、彻底删除 ----------
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// 回收站里一项的名字：<日期时间>-<项目> 或 <日期时间>-<项目>-备注（旧版的备注没有日期时间）
function parseName(name) {
  const m = STAMP.exec(name);
  const rest = m ? name.slice(m[0].length) : name;
  const notes = rest.endsWith('-备注');
  return { slug: notes ? rest.slice(0, -3) : rest, notes };
}
// 回收站里直接的一项；名字不对、不存在都不认
function entryPath(root, name) {
  name = String(name ?? '');
  if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) return null;
  const f = path.join(root, TRASH, name);
  try { fs.lstatSync(f); return f; } catch { return null; }
}
function qaFiles(dir) {
  try { return fs.readdirSync(path.join(dir, 'qa')).filter((n) => n.endsWith('.json')); } catch { return []; }
}

// 首页用：最近删的在前。项目：标题、问了几个；备注：哪个项目的、几条、第一条问的什么
export function listTrash(root, { days = KEEP_DAYS, now = Date.now() } = {}) {
  let names = [];
  try { if (fs.lstatSync(path.join(root, TRASH)).isDirectory()) names = fs.readdirSync(path.join(root, TRASH)); } catch { /* 没有回收站 */ }
  const out = [];
  for (const name of names) {
    const f = path.join(root, TRASH, name);
    let st;
    try { st = fs.lstatSync(f); } catch { continue; }
    if (!st.isDirectory()) continue;
    const at = trashedAt(f);
    const { slug, notes } = parseName(name);
    const left = Math.max(0, Math.ceil((at + days * DAY - now) / DAY));
    if (notes) {
      const qs = qaFiles(f).map((n) => readJson(path.join(f, 'qa', n))).filter((x) => x && typeof x.q === 'string').sort((a, b) => String(a.at).localeCompare(String(b.at)));
      const topic = readJson(path.join(root, slug, 'topic.json'));
      out.push({ name, kind: 'notes', slug, project: topic?.title || '', projectHere: !!topic, count: qs.length, first: qs[0]?.q || '', at: new Date(at).toISOString(), left });
    } else {
      const topic = readJson(path.join(f, 'topic.json'));
      if (!topic) continue; // 不是我们放进来的项目，不列、不动
      out.push({ name, kind: 'project', slug, title: topic.title || slug, count: qaFiles(path.join(f, 'data')).length, taken: fs.existsSync(path.join(root, slug)), at: new Date(at).toISOString(), left });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

// 恢复：项目挪回数据目录（同名的已经在了就不动）；备注挪回项目的 data/qa/（项目得在，已经有的同名问答不覆盖）
export function restoreTrash(root, name) {
  const f = entryPath(root, name);
  if (!f) return { error: 'not_found' };
  const { slug, notes } = parseName(path.basename(f));
  if (!slug || slug.startsWith('.') || slug.startsWith('_')) return { error: 'not_found' };
  const to = path.join(root, slug);
  if (!notes) {
    if (!fs.existsSync(path.join(f, 'topic.json'))) return { error: 'not_found' };
    if (fs.existsSync(to)) return { error: 'exists' };
    fs.renameSync(f, to);
    return { ok: true, slug };
  }
  if (!fs.existsSync(path.join(to, 'topic.json'))) return { error: 'no_project' };
  const qd = path.join(to, 'data', 'qa');
  fs.mkdirSync(qd, { recursive: true });
  let moved = 0;
  for (const n of qaFiles(f)) {
    if (fs.existsSync(path.join(qd, n))) continue;
    fs.renameSync(path.join(f, 'qa', n), path.join(qd, n));
    moved++;
  }
  // 都挪回去了就把这一项去掉；有同名没挪的，留着
  if (!qaFiles(f).length) fs.rmSync(f, { recursive: true, force: true });
  return { ok: true, slug, moved };
}

// 彻底删除回收站里的一项（只认回收站里直接的一项，链接只删链接本身）
export function purgeTrash(root, name) {
  const f = entryPath(root, name);
  if (!f) return { error: 'not_found' };
  fs.rmSync(f, { recursive: true, force: true, maxRetries: 3 });
  return { ok: true };
}
