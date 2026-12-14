// 数据目录的取法：环境变量 > 程序目录的 data-home.txt > ~/.vibe-learning。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dataHome, readHomeFile, writeHomeFile, HOME_FILE } from '../home.mjs';

test('数据目录：环境变量优先，其次 data-home.txt，最后默认', () => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 中文 app-'));
  try {
    const fallback = path.join(os.homedir(), '.vibe-learning');
    assert.equal(dataHome({}, app), fallback);
    const chosen = path.join(app, '学习 记录');
    writeHomeFile(chosen, app);
    assert.equal(readHomeFile(app), chosen);
    assert.equal(dataHome({}, app), chosen);
    assert.equal(dataHome({ VISUAL_LEARNING_HOME: '/old' }, app), '/old');
    assert.equal(dataHome({ VIBE_LEARNING_HOME: '/env', VISUAL_LEARNING_HOME: '/old' }, app), '/env');
    // PowerShell 5.1 写的文件带 BOM 和 CRLF
    fs.writeFileSync(path.join(app, HOME_FILE), '﻿' + chosen + '\r\n');
    assert.equal(dataHome({}, app), chosen);
    // 相对路径不认，退回默认
    fs.writeFileSync(path.join(app, HOME_FILE), 'data\n');
    assert.equal(dataHome({}, app), fallback);
    assert.throws(() => writeHomeFile('data', app));
  } finally {
    fs.rmSync(app, { recursive: true, force: true });
  }
});

test('首页卡片：认得出论文、代码和资料、话题，数得出复述', async () => {
  const { listTopics } = await import('../render.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 首页-'));
  try {
    const mk = (slug, topic, files = [], qas = []) => {
      fs.mkdirSync(path.join(root, slug, 'data', 'qa'), { recursive: true });
      fs.writeFileSync(path.join(root, slug, 'topic.json'), JSON.stringify({ slug, title: slug, ...topic }));
      for (const f of files) { fs.mkdirSync(path.dirname(path.join(root, slug, f)), { recursive: true }); fs.writeFileSync(path.join(root, slug, f), 'x'); }
      qas.forEach((q, i) => fs.writeFileSync(path.join(root, slug, 'data', 'qa', 'q' + i + '.json'), JSON.stringify({ id: 'q' + i, at: '2026-01-0' + (i + 1) + 'T00:00:00Z', ...q })));
    };
    mk('paper', { sources: [{ path: 'uploads/' }, { path: 'pdf-text/' }] }, ['uploads/论文 一.pdf', 'uploads/b.PDF'], [{ q: '讲讲' }, { q: '复述', thread: 't', retell: { qa: 'q0' } }]);
    mk('code', { sources: [{ path: 'D:\\research\\rl-agent\\' }] });
    mk('topic', {});
    // 传了别的文件（不是 PDF）：sources 里的 uploads 是绝对路径，不能当成导入的文件夹
    mk('notes', { sources: [{ path: path.join(root, 'notes', 'uploads') }] }, ['uploads/笔记.md']);
    const by = Object.fromEntries(listTopics(root).map((t) => [t.slug, t]));
    assert.equal(by.paper.kind, 'paper');
    assert.match(by.paper.src, /^(论文 一|b) 等 2 篇$/);
    assert.equal(by.paper.count, 1);
    assert.equal(by.paper.retells, 1);
    assert.equal(by.code.kind, 'code');
    assert.equal(by.code.src, 'rl-agent');
    assert.equal(by.topic.kind, 'topic');
    assert.equal(by.topic.src, '');
    assert.equal(by.notes.kind, 'code');
    assert.equal(by.notes.src, '笔记.md');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
