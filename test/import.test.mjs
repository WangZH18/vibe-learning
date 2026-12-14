// 导入自己的资料：选的文件夹只记路径、上传的文件存进 uploads/、PDF 转成文字、开题读到这些资料。
// 用假的 `codex app-server` 开题，不消耗额度。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { safeRel, cleanFolder, pdfToText, pdfJobs } from '../import.mjs';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// 一个最小的 PDF：每页一行英文
function makePdf(lines) {
  const objs = [];
  const pages = lines.map((_, i) => 3 + i * 2);
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push('<< /Type /Pages /Kids [' + pages.map((n) => n + ' 0 R').join(' ') + '] /Count ' + lines.length + ' >>');
  const font = 3 + lines.length * 2;
  lines.forEach((t, i) => {
    const stream = 'BT /F1 18 Tf 72 720 Td (' + t.replace(/[()\\]/g, '\\$&') + ') Tj ET';
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ' + font + ' 0 R >> >> /Contents ' + (4 + i * 2) + ' 0 R >>');
    objs.push('<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream');
  });
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const xref = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offsets.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('');
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}

const MOCK = `
const fs = require('node:fs');
const readline = require('node:readline');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (!m.method || m.id == null) return;
  if (m.method === 'initialize') return out({ id: m.id, result: {} });
  if (m.method === 'config/read') return out({ id: m.id, result: { config: {} } });
  if (m.method === 'skills/list') return out({ id: m.id, result: { data: [] } });
  if (m.method === 'windowsSandbox/readiness') return out({ id: m.id, result: { status: 'ready' } });
  if (m.method === 'thread/start') return out({ id: m.id, result: { thread: { id: 't1' }, model: 'mock-model' } });
  if (m.method === 'turn/start') {
    const prompt = m.params.input[0].text;
    fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify({ prompt }) + '\\n');
    out({ id: m.id, result: {} });
    const answer = JSON.stringify({ title: '嵌套覆盖模型', scope: '看懂论文和代码', brief: '模型 $\\\\min c^T x$', starters: ['目标函数在管什么？'], sources: [{ url: 'https://example.org/paper', note: '论文主页' }] }) + '\\n=====项目地图=====\\n# 项目地图\\n\\n| 公式 | 代码 |\\n|---|---|\\n| (1) | solve.py |';
    out({ method: 'item/started', params: { item: { type: 'agentMessage', id: 'a1' } } });
    out({ method: 'item/agentMessage/delta', params: { itemId: 'a1', delta: answer } });
    out({ method: 'item/completed', params: { item: { type: 'agentMessage', id: 'a1', text: answer } } });
    out({ method: 'turn/completed', params: { turn: { status: 'completed', items: [{ type: 'agentMessage', text: answer }] } } });
  }
});
`;

test('上传的文件名：去掉 ..、Windows 不能用的字符和保留名', () => {
  assert.equal(safeRel('论文/第 1 章.pdf'), '论文/第 1 章.pdf');
  assert.equal(safeRel('..\\..\\evil.txt'), 'evil.txt');
  assert.equal(safeRel('/abs/a:b?.md'), 'abs/a_b_.md');
  assert.equal(safeRel('con.txt'), '_con.txt');
  assert.equal(safeRel('a. '), 'a');
  assert.equal(safeRel('../..'), null);
  assert.equal(safeRel(''), null);
  assert.equal(safeRel('a/b/c/d/e/f/g/h/i'), null);
});

test('文件夹路径：去掉引号，不存在、相对路径都不算', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 导入-'));
  try {
    assert.equal(cleanFolder('"' + tmp + '"'), path.resolve(tmp));
    assert.equal(cleanFolder(path.join(tmp, '没有')), null);
    assert.equal(cleanFolder('relative/dir'), null);
    assert.equal(cleanFolder(''), null);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('PDF 转文字：一页一节', { timeout: 30000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl pdf 中文-'));
  try {
    const f = path.join(tmp, 'a.pdf');
    fs.writeFileSync(f, makePdf(['Nested set covering model', 'Column generation step']));
    const { pages, text } = await pdfToText(f);
    assert.equal(pages, 2);
    assert.match(text, /## 第 1 页\n\nNested set covering model/);
    assert.match(text, /## 第 2 页\n\nColumn generation step/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('找要转的 PDF：跳过依赖和隐藏文件夹，同名文件夹分开', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl jobs-'));
  try {
    const dir = path.join(tmp, 'proj');
    const mk = (p) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, ''); };
    mk(path.join(dir, 'uploads', 'p.pdf'));
    mk(path.join(tmp, 'a', 'code', 'refs', 'x.PDF'));
    mk(path.join(tmp, 'a', 'code', 'node_modules', 'y.pdf'));
    mk(path.join(tmp, 'a', 'code', '.git', 'z.pdf'));
    mk(path.join(tmp, 'b', 'code', 'w.pdf'));
    const jobs = pdfJobs(dir, [path.join(tmp, 'a', 'code'), path.join(tmp, 'b', 'code')]);
    const rel = jobs.map((j) => path.relative(path.join(dir, 'pdf-text'), j.out).split(path.sep).join('/'));
    assert.deepEqual(rel, ['uploads/p.pdf.md', 'code/refs/x.PDF.md', 'code-2/w.pdf.md']);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('新建项目带上文件夹和文件：传上去、转 PDF、开题读到资料', { timeout: 60000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl import 中文 空格-'));
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const mock = path.join(tmp, 'mock codex.js');
  fs.writeFileSync(mock, MOCK);
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"commonjs"}');
  const log = path.join(tmp, 'log.jsonl');
  const data = path.join(tmp, '数据');
  // 学习者自己的项目：一份代码、一个参考文献 PDF
  const proj = path.join(tmp, '我的 项目');
  fs.mkdirSync(path.join(proj, 'references'), { recursive: true });
  fs.writeFileSync(path.join(proj, 'solve.py'), 'def solve():\n    pass\n');
  fs.writeFileSync(path.join(proj, 'references', 'ref.pdf'), makePdf(['Reference paper text']));
  const before = fs.readdirSync(proj, { recursive: true }).sort();
  const env = { ...process.env, VIBE_LEARNING_HOME: data, VIBE_LEARNING_PORT: String(port), VIBE_LEARNING_NO_OPEN: '1', VIBE_LEARNING_CODEX: mock, VIBE_LEARNING_BACKEND: 'codex', MOCK_LOG: log };
  const server = spawn(process.execPath, [path.join(here, 'serve.mjs'), 'run'], { env, stdio: 'ignore', windowsHide: true });
  const base = 'http://127.0.0.1:' + port;
  const headers = { Origin: base, 'Content-Type': 'application/json', Connection: 'close' };
  try {
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = (await fetch(base + '/__vl')).ok; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.ok(ready, '服务起来了');

    // 找不到的文件夹：不开项目
    const bad = await fetch(base + '/api/new', { method: 'POST', headers, body: JSON.stringify({ q: '', folders: [path.join(tmp, '没有')] }) });
    assert.equal(bad.status, 400);

    const r = await fetch(base + '/api/new', { method: 'POST', headers, body: JSON.stringify({ q: '', folders: ['"' + proj + '"'], files: true }) });
    const { slug, q } = await r.json();
    assert.match(q, /整体过一遍/, '没写问题时替他问全貌');
    const dir = path.join(data, slug);
    let topic = JSON.parse(fs.readFileSync(path.join(dir, 'topic.json'), 'utf8'));
    assert.equal(topic.preparing, true);
    assert.equal(topic.title, '我的 项目');
    assert.equal(topic.sources[0].path, path.resolve(proj));

    // 传文件：原样的字节，名字里带文件夹；类型不对不收；名字里的 .. 去掉
    const up = (name, body, type = 'application/octet-stream') => fetch(base + '/' + slug + '/api/upload?name=' + encodeURIComponent(name), { method: 'POST', headers: { ...headers, 'Content-Type': type }, body });
    assert.equal((await up('笔记.md', 'x', 'text/plain')).status, 415);
    assert.equal((await up('论文/主论文.pdf', makePdf(['Main paper about nested covering']))).status, 200);
    assert.equal((await up('../../逃出去.md', '# 笔记\n')).status, 200);
    assert.ok(fs.existsSync(path.join(dir, 'uploads', '论文', '主论文.pdf')));
    assert.ok(fs.existsSync(path.join(dir, 'uploads', '逃出去.md')));
    assert.ok(!fs.existsSync(path.join(data, '逃出去.md')));
    // 没传完之前不开题
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(!fs.existsSync(log), '传完文件之前没开题');

    assert.equal((await fetch(base + '/' + slug + '/api/prepare', { method: 'POST', headers, body: '{}' })).status, 200);
    // 两个 PDF 都转成了文字：上传的和他项目里的
    assert.match(fs.readFileSync(path.join(dir, 'pdf-text', 'uploads', '论文', '主论文.pdf.md'), 'utf8'), /Main paper about nested covering/);
    assert.match(fs.readFileSync(path.join(dir, 'pdf-text', '我的 项目', 'references', 'ref.pdf.md'), 'utf8'), /Reference paper text/);

    for (let i = 0; i < 100; i++) {
      topic = JSON.parse(fs.readFileSync(path.join(dir, 'topic.json'), 'utf8'));
      if (!topic.preparing) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(topic.preparing, undefined, '开题写完了');
    assert.equal(topic.title, '嵌套覆盖模型');
    assert.equal(topic.brief, '模型 $\\min c^T x$', '公式里的反斜杠没坏');
    const paths = topic.sources.map((s) => s.path || s.url);
    assert.deepEqual(paths, [path.resolve(proj), path.join(dir, 'uploads'), path.join(dir, 'pdf-text'), 'https://example.org/paper'], '他导入的留着，开题找的接在后面');
    assert.match(fs.readFileSync(path.join(dir, 'files', '项目地图.md'), 'utf8'), /^# 项目地图\n\n\| 公式 \| 代码 \|/);
    const prompt = JSON.parse(fs.readFileSync(log, 'utf8').trim().split('\n')[0]).prompt;
    assert.match(prompt, /【他导入的资料】/);
    assert.ok(prompt.includes(path.resolve(proj)), '开题拿到了文件夹路径');
    assert.ok(prompt.includes(path.join(dir, 'pdf-text')), '开题知道 PDF 转好的文字在哪');
    // 他的项目一个字没动
    assert.deepEqual(fs.readdirSync(proj, { recursive: true }).sort(), before);
  } finally {
    server.kill();
    await new Promise((r) => setTimeout(r, 300));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
