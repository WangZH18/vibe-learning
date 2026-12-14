// 回收站：挪进来超过 30 天的才永久删，只删 _deleted/ 里的。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanTrash, trashStamp, trashedAt, TRASH } from '../trash.mjs';

const DAY = 24 * 60 * 60 * 1000;
const put = (f, text = 'x', mtime) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  if (mtime) fs.utimesSync(f, mtime / 1000, mtime / 1000);
};
const age = (f, mtime) => fs.utimesSync(f, mtime / 1000, mtime / 1000);

test('日期时间：起的名字能读回同一时刻', () => {
  const d = new Date(2026, 11, 14, 9, 5, 7);
  assert.equal(trashStamp(d), '2026-12-14-090507');
  assert.equal(trashedAt(path.join('x', trashStamp(d) + '-项目 一')), d.getTime());
});

test('回收站：超过 30 天的删掉，没到的、回收站外面的都不动', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 回收站-'));
  try {
    const now = new Date(2026, 11, 14, 12, 0, 0).getTime();
    const bin = path.join(root, TRASH);
    const stamp = (daysAgo) => trashStamp(new Date(now - daysAgo * DAY));
    // 按名字里的日期时间算，不看里面文件的修改时间（文件可能早就写好了）
    put(path.join(bin, stamp(31) + '-旧项目', 'topic.json'), '{}', now);
    put(path.join(bin, stamp(29) + '-新项目', 'topic.json'), '{}', now - 400 * DAY);
    put(path.join(bin, stamp(40) + '-论文-备注', 'qa', 'a.json'));
    // 旧版放进来的 <项目>-备注/，名字里没有日期时间：看里面最晚的修改时间
    const oldNotes = path.join(bin, '旧-备注');
    put(path.join(oldNotes, 'qa', 'a.json'), '{}', now - 60 * DAY);
    age(path.join(oldNotes, 'qa'), now - 60 * DAY);
    age(oldNotes, now - 60 * DAY);
    const mixed = path.join(bin, '混-备注');
    put(path.join(mixed, 'qa', 'old.json'), '{}', now - 60 * DAY);
    put(path.join(mixed, 'qa', 'new.json'), '{}', now - 60 * DAY);
    age(path.join(mixed, 'qa'), now - 2 * DAY); // 前天又挪进来一条：文件夹的修改时间是前天
    age(mixed, now - 60 * DAY);
    // 回收站外面：项目、备份，就算很旧也不碰
    put(path.join(root, '我的项目', 'topic.json'), '{}', now - 400 * DAY);
    put(path.join(root, '_backup', stamp(100) + '-我的项目', 'topic.json'));

    const gone = cleanTrash(root, { now }).sort();
    assert.deepEqual(gone, [stamp(31) + '-旧项目', stamp(40) + '-论文-备注', '旧-备注'].sort());
    assert.deepEqual(fs.readdirSync(bin).sort(), [stamp(29) + '-新项目', '混-备注'].sort());
    assert.ok(fs.existsSync(path.join(mixed, 'qa', 'old.json')));
    assert.ok(fs.existsSync(path.join(root, '我的项目', 'topic.json')));
    assert.ok(fs.existsSync(path.join(root, '_backup', stamp(100) + '-我的项目', 'topic.json')));
    // 再跑一次不出错、不多删
    assert.deepEqual(cleanTrash(root, { now }), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('回收站：没有回收站不出错；回收站里的链接只删链接，不删它指向的东西', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 回收站链接-'));
  try {
    assert.deepEqual(cleanTrash(root), []);
    const outside = path.join(root, '别处');
    put(path.join(outside, '重要.txt'));
    const now = Date.now();
    const link = path.join(root, TRASH, trashStamp(new Date(now - 45 * DAY)) + '-链接');
    fs.mkdirSync(path.dirname(link), { recursive: true });
    try { fs.symlinkSync(outside, link, 'junction'); } catch { t.skip('建不了链接'); return; }
    assert.equal(cleanTrash(root, { now }).length, 1);
    assert.ok(!fs.existsSync(link));
    assert.ok(fs.existsSync(path.join(outside, '重要.txt')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('首页的回收站：列出项目和备注、恢复、彻底删除，只认回收站里直接的一项', async () => {
  const { listTrash, restoreTrash, purgeTrash } = await import('../trash.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 回收站页面-'));
  try {
    const bin = path.join(root, TRASH);
    const now = new Date(2026, 11, 14, 12, 0, 0).getTime();
    const s1 = trashStamp(new Date(now - 2 * DAY));
    const s2 = trashStamp(new Date(now - 1 * DAY));
    // 删掉的项目 p1（问了 2 个），还在的项目 p2 里删掉的 2 条备注，已经删了的项目 p3 的备注
    put(path.join(bin, s1 + '-p1', 'topic.json'), JSON.stringify({ title: '项目一' }));
    put(path.join(bin, s1 + '-p1', 'data', 'qa', 'a.json'), '{}');
    put(path.join(bin, s1 + '-p1', 'data', 'qa', 'b.json'), '{}');
    put(path.join(root, 'p2', 'topic.json'), JSON.stringify({ title: '项目二' }));
    put(path.join(root, 'p2', 'data', 'qa', 'keep.json'), '{}');
    put(path.join(bin, s2 + '-p2-备注', 'qa', 'n1.json'), JSON.stringify({ id: 'n1', q: '第一条', at: '2026-12-01' }));
    put(path.join(bin, s2 + '-p2-备注', 'qa', 'n2.json'), JSON.stringify({ id: 'n2', q: '第二条', at: '2026-12-02' }));
    put(path.join(bin, s2 + '-p3-备注', 'qa', 'x.json'), JSON.stringify({ q: '孤儿' }));
    put(path.join(bin, '不是项目', 'a.txt')); // 不是我们放的：不列

    const list = listTrash(root, { now });
    assert.deepEqual(list.map((t) => t.name).sort(), [s1 + '-p1', s2 + '-p2-备注', s2 + '-p3-备注'].sort());
    const by = Object.fromEntries(list.map((t) => [t.name, t]));
    assert.deepEqual([by[s1 + '-p1'].kind, by[s1 + '-p1'].title, by[s1 + '-p1'].count, by[s1 + '-p1'].left, by[s1 + '-p1'].taken], ['project', '项目一', 2, 28, false]);
    assert.deepEqual([by[s2 + '-p2-备注'].kind, by[s2 + '-p2-备注'].project, by[s2 + '-p2-备注'].count, by[s2 + '-p2-备注'].first, by[s2 + '-p2-备注'].left], ['notes', '项目二', 2, '第一条', 29]);
    assert.equal(by[s2 + '-p3-备注'].projectHere, false);
    assert.equal(list[0].name.startsWith(s2), true, '最近删的在前');

    // 恢复备注：挪回项目的 data/qa/，原有的不动；项目不在的恢复不了
    assert.deepEqual(restoreTrash(root, s2 + '-p2-备注'), { ok: true, slug: 'p2', moved: 2 });
    assert.deepEqual(fs.readdirSync(path.join(root, 'p2', 'data', 'qa')).sort(), ['keep.json', 'n1.json', 'n2.json']);
    assert.ok(!fs.existsSync(path.join(bin, s2 + '-p2-备注')));
    assert.equal(restoreTrash(root, s2 + '-p3-备注').error, 'no_project');

    // 恢复项目：挪回原名；同名的已经在了就不动
    fs.mkdirSync(path.join(root, 'p1'));
    assert.equal(restoreTrash(root, s1 + '-p1').error, 'exists');
    fs.rmdirSync(path.join(root, 'p1'));
    assert.deepEqual(restoreTrash(root, s1 + '-p1'), { ok: true, slug: 'p1' });
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'p1', 'topic.json'), 'utf8')).title, '项目一');

    // 彻底删除：只认回收站里直接的一项
    for (const bad of ['..', '.', '', '../p2', 'p2/../..', '..\\p2', '不存在']) assert.equal(purgeTrash(root, bad).error, 'not_found', bad);
    assert.ok(fs.existsSync(path.join(root, 'p2', 'topic.json')));
    assert.deepEqual(purgeTrash(root, s2 + '-p3-备注'), { ok: true });
    assert.ok(!fs.existsSync(path.join(bin, s2 + '-p3-备注')));
    assert.deepEqual(listTrash(root, { now }), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
