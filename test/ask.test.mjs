// node serve.mjs --ask：skill 用的那条命令。开服务、建项目、带上资料、给出学习页地址。各平台都跑，不花额度。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test('--ask：开项目、带上 --with 给的文件夹和文件、地址里带着第一句话', { timeout: 30000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl ask 中文-'));
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  // 开题用的 AI：一个马上退出的假 codex，开题失败也不影响建项目
  const mock = path.join(tmp, 'codex.js');
  fs.writeFileSync(mock, 'process.exit(1)\n');
  const data = path.join(tmp, '数据');
  const paper = path.join(tmp, '我的 论文.pdf');
  const project = path.join(tmp, '项目 文件夹');
  fs.writeFileSync(paper, '%PDF-1.4\n');
  fs.mkdirSync(project);
  const env = { ...process.env, VIBE_LEARNING_HOME: data, VIBE_LEARNING_PORT: String(port), VIBE_LEARNING_NO_OPEN: '1', VIBE_LEARNING_NO_WARM: '1', VIBE_LEARNING_CODEX: mock, VIBE_LEARNING_BACKEND: 'codex' };
  const run = (args, input) => spawnSync(process.execPath, [path.join(here, 'serve.mjs'), '--ask', ...args], { env, cwd: tmp, input: input ?? '', encoding: 'utf8', windowsHide: true });
  try {
    const q = '这篇论文 "第 3 节" 在讲什么';
    let r = run([q, '--with', paper, '--with', '项目 文件夹']);
    assert.equal(r.status, 0, r.stderr);
    const url = r.stdout.trim().split('\n').pop();
    const m = url.match(new RegExp(`^http://127\\.0\\.0\\.1:${port}/([a-z0-9]+)/\\?ask=(.+)$`));
    assert.ok(m, url);
    assert.equal(decodeURIComponent(m[2]), q);
    const topic = JSON.parse(fs.readFileSync(path.join(data, m[1], 'topic.json'), 'utf8'));
    // 相对路径照当前文件夹算
    assert.deepEqual(topic.sources.map((s) => s.path), [paper, project]);
    assert.equal(topic.imported, true);

    // 只给资料、不写问题：服务替他想好第一句
    r = run(['--with', project]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(decodeURIComponent(r.stdout.trim().split('\n').pop()), /\?ask=.*整体过一遍/);

    // 问题从标准输入给（多行、带引号）
    r = run([], '第一行\n"第二行"\n');
    assert.equal(r.status, 0, r.stderr);
    assert.match(decodeURIComponent(r.stdout.trim().split('\n').pop()), /\?ask=第一行\n"第二行"$/);

    // 出错：路径不存在、什么都没给
    r = run(['问题', '--with', path.join(tmp, '没有')]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /找不到/);
    r = run([]);
    assert.equal(r.status, 1);
  } finally {
    execFileSync(process.execPath, [path.join(here, 'serve.mjs'), 'stop'], { env, windowsHide: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
