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
