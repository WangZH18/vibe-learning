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
