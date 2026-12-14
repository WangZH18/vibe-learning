// 一键更新（update.mjs）和登记 skill（skill.mjs）：各平台都跑，不联网、不碰真的主目录。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readZip, readFolder, applyFiles, newestZip, launcherEnv, installedVersion, MANIFEST } from '../update.mjs';
import { installSkills, pointerSkill, APP_DIR_FILE } from '../skill.mjs';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), name));

// 做一个和 GitHub 下载的一样的 ZIP：外面一层「仓库名-main/」，注释是提交号
function makeZip(files, comment = '') {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const packed = zlib.deflateRawSync(data);
    const n = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(0x0800, 6); // 文件名是 UTF-8
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, n, packed);
    centrals.push(central, n);
    offset += 30 + n.length + packed.length;
  }
  const cd = Buffer.concat(centrals);
  const c = Buffer.from(comment);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(c.length, 20);
  return Buffer.concat([...locals, cd, end, c]);
}

const SHA1 = 'a'.repeat(40);
const SHA2 = 'b'.repeat(40);
const base = { 'serve.mjs': 'v1', 'SKILL.md': '---\nname: vibe-learning\ndescription: 测试\n---\n\n# Vibe Learning\n', 'update.mjs': 'u' };

test('读 GitHub 的 ZIP：去掉外层文件夹，提交号当版本，中文文件名', () => {
  const z = readZip(makeZip({ 'vibe-learning-main/serve.mjs': 'x', 'vibe-learning-main/docs/设计.md': '中文' }, SHA1));
  assert.equal(z.comment, SHA1);
  assert.deepEqual([...z.files.keys()].sort(), ['docs/设计.md', 'serve.mjs']);
  assert.equal(z.files.get('docs/设计.md').toString(), '中文');
  assert.throws(() => readZip(makeZip({ 'x/../../evil.txt': 'x' })), /不安全/);
  assert.throws(() => readZip(Buffer.from('not a zip at all, definitely not')), /不是 ZIP/);
});

test('装进现有的程序文件夹：不改名、不碰学习记录和入口，删掉新版不要的文件，同版本可识别', () => {
  const app = tmp('vl 更新 app-');
  try {
    // 他现在的样子：旧程序 + 安装时写的 data-home.txt、启动入口、程序文件夹里的学习记录
    fs.writeFileSync(path.join(app, 'data-home.txt'), 'D:\\VibeLearning\\data\n');
    fs.writeFileSync(path.join(app, 'Start Vibe Learning.ps1'), "\ufeff$ErrorActionPreference = 'Stop'\r\n$env:VIBE_LEARNING_CODEX = 'C:\\Program Files\\it''s\\codex.exe'\r\n$env:VIBE_LEARNING_BACKEND = 'codex'\r\nStart-Process x\r\n");
    fs.writeFileSync(path.join(app, 'Vibe Learning.lnk'), 'lnk');
    fs.mkdirSync(path.join(app, 'data', 'p1'), { recursive: true });
    fs.writeFileSync(path.join(app, 'data', 'p1', 'topic.json'), '{}');
    fs.writeFileSync(path.join(app, '我自己的笔记.txt'), '别删');

    const v1 = readZip(makeZip(Object.fromEntries(Object.entries({ ...base, 'old/gone.mjs': 'g' }).map(([k, v]) => ['vibe-learning-main/' + k, v])), SHA1));
    assert.equal(applyFiles(app, v1.files, SHA1).written, 4);
    assert.equal(installedVersion(app), SHA1);
    assert.equal(fs.readFileSync(path.join(app, 'old', 'gone.mjs'), 'utf8'), 'g');

    const v2 = readZip(makeZip(Object.fromEntries(Object.entries({ ...base, 'serve.mjs': 'v2' }).map(([k, v]) => ['vibe-learning-main/' + k, v])), SHA2));
    const r = applyFiles(app, v2.files, SHA2);
    assert.deepEqual(r, { written: 1, removed: 1 });
    assert.equal(fs.readFileSync(path.join(app, 'serve.mjs'), 'utf8'), 'v2');
    assert.equal(fs.existsSync(path.join(app, 'old')), false, '删空的文件夹也删掉');
    assert.equal(installedVersion(app), SHA2);
    // 这些都不动
    assert.equal(fs.readFileSync(path.join(app, 'data-home.txt'), 'utf8'), 'D:\\VibeLearning\\data\n');
    assert.equal(fs.readFileSync(path.join(app, 'data', 'p1', 'topic.json'), 'utf8'), '{}');
    assert.equal(fs.readFileSync(path.join(app, '我自己的笔记.txt'), 'utf8'), '别删');
    assert.ok(fs.existsSync(path.join(app, 'Vibe Learning.lnk')));
    assert.ok(!fs.readFileSync(path.join(app, MANIFEST), 'utf8').includes('data-home.txt'));
    // 上次安装的设置，重做入口时照用
    assert.deepEqual(launcherEnv(app), { VIBE_LEARNING_CODEX: "C:\\Program Files\\it's\\codex.exe", VIBE_LEARNING_BACKEND: 'codex' });
    // 不是 Vibe Learning 的 ZIP 不装
    assert.throws(() => applyFiles(app, readZip(makeZip({ 'other-main/readme.md': 'x' })).files), /不是 Vibe Learning/);
  } finally {
    fs.rmSync(app, { recursive: true, force: true });
  }
});

test('解压好的文件夹也能用（选到外面那层也行），找下载文件夹里最新的 ZIP', () => {
  const dir = tmp('vl 下载-');
  try {
    const inner = path.join(dir, 'vibe-learning-main (2)', 'vibe-learning-main');
    fs.mkdirSync(inner, { recursive: true });
    for (const [k, v] of Object.entries(base)) fs.writeFileSync(path.join(inner, k), v);
    fs.writeFileSync(path.join(inner, 'data-home.txt'), 'X:\\elsewhere\n');
    const f = readFolder(path.dirname(inner));
    assert.deepEqual([...f.files.keys()].sort(), ['SKILL.md', 'serve.mjs', 'update.mjs']);

    const old = path.join(dir, 'vibe-learning-main.zip');
    const fresh = path.join(dir, 'vibe-learning-main (1).zip');
    fs.writeFileSync(old, 'a');
    fs.writeFileSync(fresh, 'b');
    fs.writeFileSync(path.join(dir, 'other.zip'), 'c');
    fs.utimesSync(old, new Date(Date.now() - 3600e3), new Date(Date.now() - 3600e3));
    assert.equal(newestZip([dir]).file, fresh);
    assert.equal(newestZip([dir], Date.now() + 1000), null);
    // 仓库改名后浏览器下的是 vibe-learning-research-main.zip，也要认
    const renamed = path.join(dir, 'vibe-learning-research-main.zip');
    fs.writeFileSync(renamed, 'd');
    fs.utimesSync(renamed, new Date(Date.now() + 2000), new Date(Date.now() + 2000));
    assert.equal(newestZip([dir]).file, renamed);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('从本地文件夹更新整个流程：node update.mjs <文件夹>', () => {
  const app = tmp('vl app-');
  const src = tmp('vl src-');
  try {
    // 把当前仓库的程序复制两份：一份当「装好的旧版」，一份当「新版」
    const copy = (to) => {
      for (const f of execFileSync('git', ['ls-files'], { cwd: here, encoding: 'utf8' }).split('\n').filter(Boolean)) {
        if (!fs.existsSync(path.join(here, f))) continue;
        fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true });
        fs.copyFileSync(path.join(here, f), path.join(to, f));
      }
      for (const f of ['update.mjs', 'skill.mjs']) fs.copyFileSync(path.join(here, f), path.join(to, f));
    };
    copy(app);
    copy(src);
    fs.writeFileSync(path.join(src, 'NEW.md'), '新版');
    fs.writeFileSync(path.join(app, 'data-home.txt'), path.join(app, 'data') + '\n');
    const out = execFileSync(process.execPath, [path.join(app, 'update.mjs'), src], {
      encoding: 'utf8', env: { ...process.env, VIBE_LEARNING_NO_SETUP: '1', VIBE_LEARNING_PORT: '4197', VIBE_LEARNING_NO_DOWNLOAD: '1' },
    });
    assert.match(out, /✓ 换了 \d+ 个文件/);
    assert.match(out, /更新好了/);
    assert.equal(fs.readFileSync(path.join(app, 'NEW.md'), 'utf8'), '新版');
    assert.equal(fs.readFileSync(path.join(app, 'data-home.txt'), 'utf8'), path.join(app, 'data') + '\n');
    // 再来一次：一个文件都没变，就说已经是最新版，什么都不动
    const again = execFileSync(process.execPath, [path.join(app, 'update.mjs'), src], {
      encoding: 'utf8', env: { ...process.env, VIBE_LEARNING_NO_SETUP: '1', VIBE_LEARNING_PORT: '4197', VIBE_LEARNING_NO_DOWNLOAD: '1' },
    });
    assert.match(again, /已经是最新版，什么都没动/);
    assert.doesNotMatch(again, /换了/);
  } finally {
    fs.rmSync(app, { recursive: true, force: true });
    fs.rmSync(src, { recursive: true, force: true });
  }
});

test('登记 skill：Codex 的 ~/.agents/skills 总写，有 ~/.claude 才写 Claude Code 的；别人的不动；程序本身就是 skill 时跳过', () => {
  const home = tmp('vl 主目录-');
  const app = tmp('vl 程序 app-');
  try {
    fs.copyFileSync(path.join(here, 'SKILL.md'), path.join(app, 'SKILL.md'));
    let r = installSkills(app, home);
    const codex = path.join(home, '.agents', 'skills', 'vibe-learning');
    assert.deepEqual(r.installed, [codex]);
    const text = fs.readFileSync(path.join(codex, 'SKILL.md'), 'utf8');
    assert.match(text, /^---\nname: vibe-learning\n/);
    assert.ok(text.includes('程序文件夹 `$VL`：`' + app + '`'));
    assert.equal(fs.readFileSync(path.join(codex, APP_DIR_FILE), 'utf8').trim(), app);
    assert.equal(text, pointerSkill(app));

    // 有 ~/.claude，但那里已经有别人的 vibe-learning：不动
    const claude = path.join(home, '.claude', 'skills', 'vibe-learning');
    fs.mkdirSync(claude, { recursive: true });
    fs.writeFileSync(path.join(claude, 'SKILL.md'), '别人的');
    r = installSkills(app, home);
    assert.deepEqual(r.installed, [codex]);
    assert.equal(r.skipped[0].dir, claude);
    assert.equal(fs.readFileSync(path.join(claude, 'SKILL.md'), 'utf8'), '别人的');

    // 我们写的（有 app-dir.txt）就更新
    fs.writeFileSync(path.join(claude, APP_DIR_FILE), 'old\n');
    r = installSkills(app, home);
    assert.deepEqual(r.installed, [codex, claude]);

    // Mac 上程序就装在 ~/.claude/skills/vibe-learning：那里不写
    fs.copyFileSync(path.join(here, 'SKILL.md'), path.join(claude, 'SKILL.md'));
    r = installSkills(claude, home);
    assert.ok(!r.installed.includes(claude));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(app, { recursive: true, force: true });
  }
});
