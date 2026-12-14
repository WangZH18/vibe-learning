// 学习页右边的侧栏：只读得到 uploads/、sources 里的路径、files/，别的地方一律不给。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sourceRoots, allowedSource, listSource, firstPdf, sendSource } from '../source.mjs';

function fixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 侧栏-'));
  const dir = path.join(base, 'data', '我的论文');
  const code = path.join(base, '代码 项目');
  fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'data', 'qa'), { recursive: true });
  fs.mkdirSync(path.join(code, 'src'), { recursive: true });
  fs.mkdirSync(path.join(code, 'node_modules', 'x'), { recursive: true });
  fs.mkdirSync(path.join(code, '.git'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'uploads', '论文.pdf'), '%PDF-1.4 test');
  fs.writeFileSync(path.join(dir, 'topic.json'), '{}');
  fs.writeFileSync(path.join(code, 'src', 'train.py'), 'print("hi")\n');
  fs.writeFileSync(path.join(code, 'README.md'), '# 说明\n');
  fs.writeFileSync(path.join(code, 'model.bin'), Buffer.from([0, 1, 2]));
  fs.writeFileSync(path.join(base, 'secret.txt'), 'no');
  const topic = { sources: [{ path: path.join(dir, 'uploads') }, { path: code }] };
  return { base, dir, code, topic };
}

test('侧栏的根：uploads、导入的文件夹；项目自己的文件夹不重复列', () => {
  const { base, dir, code, topic } = fixture();
  try {
    const roots = sourceRoots(dir, topic);
    assert.deepEqual(roots.map((r) => r.name), ['传上来的文件', '代码 项目']);
    assert.ok(roots.every((r) => r.dir));
    fs.mkdirSync(path.join(dir, 'files'));
    assert.equal(sourceRoots(dir, topic).length, 2, 'files/ 空着不列');
    fs.writeFileSync(path.join(dir, 'files', '项目地图.md'), '# 地图');
    assert.equal(sourceRoots(dir, topic).at(-1).name, 'AI 整理的笔记');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('只读得到根里的文件：跳出去、项目数据、符号链接逃出去都不行', () => {
  const { base, dir, code, topic } = fixture();
  try {
    assert.ok(allowedSource(dir, topic, path.join(dir, 'uploads', '论文.pdf')));
    assert.ok(allowedSource(dir, topic, 'uploads/论文.pdf'), '相对路径按项目文件夹算');
    assert.ok(allowedSource(dir, topic, path.join(code, 'src', 'train.py')));
    assert.equal(allowedSource(dir, topic, path.join(dir, 'topic.json')), null);
    assert.equal(allowedSource(dir, topic, path.join(dir, 'data', 'qa')), null);
    assert.equal(allowedSource(dir, topic, path.join(code, '..', 'secret.txt')), null);
    assert.equal(allowedSource(dir, topic, 'uploads/../../../secret.txt'), null);
    assert.equal(allowedSource(dir, topic, code + '-copy'), null, '名字开头一样的旁边文件夹不算');
    assert.equal(allowedSource(dir, topic, ''), null);
    assert.equal(allowedSource(dir, topic, 'a\0b'), null);
    try {
      fs.symlinkSync(path.join(base, 'secret.txt'), path.join(code, 'link.txt'));
      assert.equal(allowedSource(dir, topic, path.join(code, 'link.txt')), null);
    } catch (e) { if (e.code !== 'EPERM') throw e; } // Windows 没权限建链接就跳过
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('一层目录：文件夹在前，隐藏的和依赖文件夹不列；找第一篇 PDF', () => {
  const { base, dir, code, topic } = fixture();
  try {
    const ls = listSource(code);
    assert.deepEqual(ls.items, [{ name: 'src', dir: true }, { name: 'model.bin', dir: false }, { name: 'README.md', dir: false }]);
    assert.equal(listSource(path.join(code, '没有')), null);
    assert.equal(firstPdf(sourceRoots(dir, topic)), path.join(dir, 'uploads', '论文.pdf'));
    fs.rmSync(path.join(dir, 'uploads', '论文.pdf'));
    fs.mkdirSync(path.join(code, 'docs', 'refs'), { recursive: true });
    fs.writeFileSync(path.join(code, 'docs', 'refs', 'a.pdf'), '%PDF');
    assert.equal(firstPdf(sourceRoots(dir, topic)), path.join(code, 'docs', 'refs', 'a.pdf'));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

// 假的 res：收下 writeHead 和写进来的内容（PDF 是 pipe 进来的）
async function send(p, range) {
  const { PassThrough } = await import('node:stream');
  const res = new PassThrough();
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  let head;
  res.writeHead = (code, h) => { head = { code, h: h || {} }; };
  const done = new Promise((r) => res.on('finish', r));
  sendSource({ headers: range ? { range } : {} }, res, p);
  await done;
  return { code: head.code, headers: head.h, body: Buffer.concat(chunks) };
}

test('给文件：PDF 原样给、能取一段；代码当纯文字；别的二进制不给', async () => {
  const { base, dir, code } = fixture();
  try {
    const pdf = await send(path.join(dir, 'uploads', '论文.pdf'));
    assert.equal(pdf.code, 200);
    assert.equal(pdf.headers['Content-Type'], 'application/pdf');
    assert.equal(pdf.body.toString(), '%PDF-1.4 test');
    const part = await send(path.join(dir, 'uploads', '论文.pdf'), 'bytes=0-3');
    assert.equal(part.code, 206);
    assert.equal(part.body.toString(), '%PDF');
    const py = await send(path.join(code, 'src', 'train.py'));
    assert.equal(py.code, 200);
    assert.match(py.headers['Content-Type'], /^text\/plain/);
    assert.match(py.headers['Content-Security-Policy'], /sandbox/);
    assert.equal(py.body.toString(), 'print("hi")\n');
    assert.equal((await send(path.join(code, 'README.md'))).code, 200);
    assert.equal((await send(path.join(code, 'model.bin'))).code, 415);
    assert.equal((await send(path.join(code, 'src'))).code, 400);
    assert.equal((await send(path.join(code, '没有.py'))).code, 404);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});
