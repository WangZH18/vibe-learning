// Codex 后端：用一个假的 `codex app-server`（JSON-RPC 走标准输入输出）跑开题和提问，不消耗额度。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pickBackend, codexCommand, saveBackendChoice, shimTarget } from '../platform.mjs';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const MOCK = `
const fs = require('node:fs');
const readline = require('node:readline');
const log = (o) => fs.appendFileSync(process.env.MOCK_LOG, JSON.stringify(o) + '\\n');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
let prompt = '';
let web = '';
let tier;
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (!m.method || m.id == null) return;
  if (m.method === 'thread/start' || m.method === 'turn/start') log({ method: m.method, params: m.params, cwd: process.cwd() });
  if (m.method === 'initialize') return out({ id: m.id, result: {} });
  if (m.method === 'config/read') return out({ id: m.id, result: { config: { mcp_servers: { mine: {} } } } });
  if (m.method === 'skills/list') return out({ id: m.id, result: { data: [] } });
  if (m.method === 'windowsSandbox/readiness') return out({ id: m.id, result: { status: 'ready' } });
  if (m.method === 'thread/start') { web = m.params.config.web_search; tier = m.params.config.service_tier; }
  if (m.method === 'thread/start') return out({ id: m.id, result: { thread: { id: 't1' }, model: 'mock-model' } });
  if (m.method === 'turn/start') {
    prompt = m.params.input[0].text;
    out({ id: m.id, result: {} });
    if (prompt === 'webfail' && web !== 'disabled') return out({ method: 'turn/completed', params: { turn: { status: 'failed', error: { message: 'Unsupported tool type: web_search' } } } });
    if (prompt === 'tierfail' && tier) return out({ method: 'turn/completed', params: { turn: { status: 'failed', error: { message: 'Invalid service_tier: priority' } } } });
    out({ method: 'item/started', params: { item: { type: 'reasoning', id: 'r0' } } });
    out({ method: 'thread/tokenUsage/updated', params: { tokenUsage: { total: { inputTokens: 900, cachedInputTokens: 800, outputTokens: 50, reasoningOutputTokens: 20 } } } });
    const answer = prompt.includes('还没有学习路线') ? '路线如下：' + JSON.stringify({ route: [{ title: '第一步', note: '先看全貌', ask: '讲讲第一步' }, { title: '', ask: '没标题的不要' }] })
      : prompt.includes('开题') || prompt.includes('JSON') ? JSON.stringify({ title: 'Codex 测试', scope: '测试', brief: '假的', starters: ['为什么？'], route: [{ title: '全貌', note: '它在解决什么', ask: '这篇在解决什么？', src: 'uploads/a.pdf#page=1' }] }) : '中文流式回答 & % " test';
    // 先说一句开场白、去读个文件，再正式回答：开场白要作废
    out({ method: 'item/started', params: { item: { type: 'agentMessage', id: 'a0' } } });
    out({ method: 'item/agentMessage/delta', params: { itemId: 'a0', delta: '我先看看' } });
    out({ method: 'item/started', params: { item: { type: 'commandExecution', id: 'c1', command: 'cat topic.json', commandActions: [{ type: 'read', name: 'topic.json' }] } } });
    out({ method: 'item/started', params: { item: { type: 'agentMessage', id: 'a1' } } });
    for (const part of [answer.slice(0, 5), answer.slice(5)]) out({ method: 'item/agentMessage/delta', params: { itemId: 'a1', delta: part } });
    out({ method: 'item/completed', params: { item: { type: 'agentMessage', id: 'a1', text: answer } } });
    out({ method: 'turn/completed', params: { turn: { status: 'completed', items: [{ type: 'agentMessage', text: answer }] } } });
  }
});
`;

test('选后端：写了就用写的，没写看装了哪个', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl backend-'));
  try {
    const mock = path.join(tmp, 'codex.js');
    fs.writeFileSync(mock, '');
    // 只看 PATH：不然这台电脑上真装着的 Claude Code、Codex 应用会被找到
    const none = { PATH: path.join(tmp, 'empty'), VIBE_LEARNING_PATH_ONLY: '1' };
    assert.equal(pickBackend('codex', none), 'codex');
    assert.equal(pickBackend(undefined, { ...none, VIBE_LEARNING_BACKEND: 'codex' }), 'codex');
    assert.equal(pickBackend('claude', { ...none, VIBE_LEARNING_BACKEND: 'codex' }), 'claude');
    assert.equal(pickBackend(undefined, none), 'claude');
    // 只装了 Codex
    assert.equal(pickBackend(undefined, { ...none, VIBE_LEARNING_CODEX: mock }), 'codex');
    assert.deepEqual(codexCommand({ VIBE_LEARNING_CODEX: mock }), { file: process.execPath, args: [mock] });
    assert.throws(() => codexCommand({ VIBE_LEARNING_CODEX: path.join(tmp, 'missing') }), /找不到/);
    // 安装时选的记进 settings.json，别的设置不动
    const data = path.join(tmp, '数据');
    fs.mkdirSync(data);
    fs.writeFileSync(path.join(data, 'settings.json'), '﻿{"readAnywhere":true}');
    assert.equal(saveBackendChoice(data, { claude: true, codex: true }, { VIBE_LEARNING_BACKEND: 'codex' }), 'codex');
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, 'settings.json'), 'utf8')), { readAnywhere: true, backend: 'codex' });
    assert.equal(saveBackendChoice(data, { claude: true, codex: true }, {}), 'codex');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('认得出 npm / pnpm 的命令垫片包的是哪个 codex.js', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl shim 中文-'));
  try {
    const js = path.join(tmp, 'store', 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    fs.mkdirSync(path.dirname(js), { recursive: true });
    fs.writeFileSync(js, '');
    const bin = path.join(tmp, 'bin');
    fs.mkdirSync(bin);
    // pnpm 风格：垫片里写着相对路径
    const cmd = path.join(bin, 'codex.cmd');
    fs.writeFileSync(cmd, '@ECHO off\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%~dp0\\..\\store\\node_modules\\@openai\\codex\\bin\\codex.js" %*\r\n'.replaceAll('\\', path.sep));
    assert.equal(shimTarget(cmd), js);
    const ps1 = path.join(bin, 'codex.ps1');
    fs.writeFileSync(ps1, '& "$basedir/../store/node_modules/@openai/codex/bin/codex.js" $args');
    assert.equal(shimTarget(ps1), js);
    // npm 风格：旁边就有 node_modules
    const npm = path.join(tmp, 'store', 'codex.cmd');
    fs.writeFileSync(npm, '');
    assert.equal(shimTarget(npm), js);
    fs.writeFileSync(cmd, '@echo off\r\n');
    assert.equal(shimTarget(cmd), null);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('Codex：开题、流式问答、权限设置', { timeout: 30000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl codex 中文-'));
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const mock = path.join(tmp, 'mock codex.cjs.js');
  fs.writeFileSync(mock, MOCK);
  const log = path.join(tmp, 'log.jsonl');
  const data = path.join(tmp, '数据');
  const env = { ...process.env, VIBE_LEARNING_HOME: data, VIBE_LEARNING_PORT: String(port), VIBE_LEARNING_NO_OPEN: '1', VIBE_LEARNING_CODEX: mock, VIBE_LEARNING_BACKEND: 'codex', MOCK_LOG: log };
  // mock 是 CommonJS：放进一个没有 "type": "module" 的目录
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"commonjs"}');
  const server = spawn(process.execPath, [path.join(here, 'serve.mjs'), 'run'], { env, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let serverLog = '';
  server.stdout.on('data', (b) => { serverLog += b; });
  const base = 'http://127.0.0.1:' + port;
  const headers = { Origin: base, 'Content-Type': 'application/json', Connection: 'close' };
  try {
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = (await fetch(base + '/__vl')).ok; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    assert.ok(ready, '服务起来了');
    const { slug } = await (await fetch(base + '/api/new', { method: 'POST', headers, body: JSON.stringify({ q: '中文问题' }) })).json();
    // 开题在后台跑完，标题换成假 Codex 起的
    let topic;
    for (let i = 0; i < 100; i++) {
      topic = JSON.parse(fs.readFileSync(path.join(data, slug, 'topic.json'), 'utf8'));
      if (!topic.preparing) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(topic.title, 'Codex 测试');
    assert.deepEqual(topic.route, [{ title: '全貌', note: '它在解决什么', ask: '这篇在解决什么？', src: 'uploads/a.pdf#page=1' }], '开题时排好学习路线');

    // 老项目没有路线：页面上点「排一条学习路线」，后台排好写回 topic.json
    const tf = path.join(data, slug, 'topic.json');
    fs.writeFileSync(tf, JSON.stringify({ ...topic, route: undefined }));
    assert.equal((await fetch(base + '/' + slug + '/api/route', { method: 'POST', headers, body: '{}' })).status, 200);
    let routed;
    for (let i = 0; i < 100; i++) {
      routed = JSON.parse(fs.readFileSync(tf, 'utf8'));
      if (!routed.routing && routed.route) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.deepEqual(routed.route, [{ title: '第一步', note: '先看全貌', ask: '讲讲第一步' }]);
    assert.equal(routed.routing, undefined, '排完去掉「正在排」');

    const ask = async (content, extra = {}) => {
      const r = await fetch(base + '/' + slug + '/api/ask', { method: 'POST', headers, body: JSON.stringify({ turns: [{ role: 'user', content }], ...extra }) });
      return (await r.text()).trim().split('\n').map((l) => JSON.parse(l));
    };
    const turnsLog = () => fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const lastStart = () => turnsLog().filter((c) => c.method === 'thread/start').pop();
    const lastTurn = () => turnsLog().filter((c) => c.method === 'turn/start').pop();

    // 不说用哪档：快。思考力度 medium，网页搜索 cached
    const lines = await ask('smoke');
    const { stats, ...last } = lines.pop();
    assert.deepEqual(last, { done: true, text: '中文流式回答 & % " test', model: 'mock-model' });
    assert.ok(lines.some((l) => l.status === '在读 topic.json' && l.reset), '读文件时告诉页面');
    assert.equal(lines.filter((l) => l.delta).map((l) => l.delta).join(''), '我先看看中文流式回答 & % " test');
    assert.equal(stats.speed, 'fast');
    assert.equal(stats.effort, 'medium');
    assert.equal(stats.search, 'cached');
    assert.deepEqual(stats.usage, { input: 900, cached: 800, output: 50, reasoning: 20 }, '用量交给页面');
    assert.ok(stats.total >= stats.first && stats.first >= stats.think, '记下开始想、首字、总共的时间');
    assert.equal(lastStart().params.config.web_search, 'cached');
    assert.equal(lastTurn().params.effort, 'medium');
    assert.equal(lastStart().params.config.service_tier, undefined, '没开加急');
    for (let i = 0; i < 20 && !/回答用时/.test(serverLog); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(serverLog, /回答用时.*首字 [\d.]+ 秒.*输入 900 词元（其中缓存 800）/);

    // 深入：high，网页搜索照 config.toml，没写用 live
    const deep = (await ask('smoke', { speed: 'deep' })).pop();
    assert.equal(deep.done, true);
    assert.equal(lastStart().params.config.web_search, 'live');
    assert.equal(lastTurn().params.effort, 'high');

    // 答完会在后台备好下一个进程，下一个问题直接用
    await new Promise((r) => setTimeout(r, 800));
    assert.equal((await ask('smoke')).pop().stats.warm, true, '用了候着的进程');

    // 接口不支持网页搜索：cached、live 都试过，关掉再试，照样答出来；之后不再试
    assert.equal((await ask('webfail')).pop().done, true);
    assert.equal(lastStart().params.config.web_search, 'disabled', '重试时关掉了网页搜索');
    const before = turnsLog().length;
    assert.equal((await ask('webfail', { speed: 'deep' })).pop().done, true);
    assert.equal(turnsLog().length - before, 2, '记住了，不再白试一次');

    // 加急：settings.json 写 fastTier 才开；接口不支持就关掉再试
    fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ fastTier: true }));
    await ask('smoke');
    assert.equal(lastStart().params.config.service_tier, 'priority');
    assert.equal((await ask('tierfail')).pop().done, true);
    assert.equal(lastStart().params.config.service_tier, undefined);

    const calls = turnsLog();
    const research = calls.find((c) => c.method === 'thread/start' && c.params.sandbox === 'read-only');
    const learn = calls.find((c) => c.method === 'thread/start' && c.params.sandbox === 'workspace-write');
    const learnTurn = calls.slice(calls.indexOf(learn)).find((c) => c.method === 'turn/start');
    assert.ok(research, '开题只读');
    assert.equal(calls.find((c) => c.method === 'turn/start').params.effort, 'high', '开题用深入');
    assert.ok(learn, '回答问题可写');
    assert.equal(learn.params.approvalPolicy, 'never');
    assert.equal(learn.params.ephemeral, true);
    assert.equal(fs.realpathSync(learn.params.cwd), fs.realpathSync(path.join(data, slug, 'files')), '回答时工作目录是 files/');
    assert.notEqual(fs.realpathSync(learn.cwd), fs.realpathSync(path.join(data, slug)), '进程不占着项目文件夹');
    assert.equal(learn.params.config.mcp_servers.mine.enabled, false, '关掉学习者自己的 MCP');
    assert.equal(learn.params.config.features.computer_use, false);
    assert.match(learn.params.baseInstructions, /只读这个学习项目的文件夹/);
    assert.deepEqual(learnTurn.params.sandboxPolicy, { type: 'workspaceWrite', writableRoots: [], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false });
  } finally {
    server.kill();
    await new Promise((r) => setTimeout(r, 300));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
