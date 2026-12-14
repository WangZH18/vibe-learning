// 回答在服务里跑完：页面走开（连接断了）AI 也不停，回来能接上、答完的存着等页面排成问答；只有「停止」才停。
// 用一个慢慢吐字的假 codex，不消耗额度。各平台都跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PARTS = ['第一段，', '第二段，', '第三段，', '第四段，', '第五段。'];

const MOCK = `
const readline = require('node:readline');
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const PARTS = ${JSON.stringify(PARTS)};
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (!m.method || m.id == null) return;
  if (m.method === 'initialize') return out({ id: m.id, result: {} });
  if (m.method === 'config/read') return out({ id: m.id, result: { config: {} } });
  if (m.method === 'skills/list') return out({ id: m.id, result: { data: [] } });
  if (m.method === 'windowsSandbox/readiness') return out({ id: m.id, result: { status: 'ready' } });
  if (m.method === 'thread/start') return out({ id: m.id, result: { thread: { id: 't1' }, model: 'mock-model' } });
  if (m.method === 'turn/interrupt') return out({ id: m.id, result: {} });
  if (m.method !== 'turn/start') return out({ id: m.id, result: {} });
  const prompt = m.params.input[0].text;
  out({ id: m.id, result: {} });
  out({ method: 'item/started', params: { item: { type: 'agentMessage', id: 'a1' } } });
  if (!prompt.startsWith('慢慢答')) {
    const a = JSON.stringify({ title: '测试', scope: '测试', brief: '假的', starters: [] });
    out({ method: 'item/agentMessage/delta', params: { itemId: 'a1', delta: a } });
    return out({ method: 'turn/completed', params: { turn: { status: 'completed', items: [{ type: 'agentMessage', text: a }] } } });
  }
  let i = 0;
  const next = () => {
    if (i < PARTS.length) { out({ method: 'item/agentMessage/delta', params: { itemId: 'a1', delta: PARTS[i++] } }); return setTimeout(next, 250); }
    const text = PARTS.join('');
    out({ method: 'turn/completed', params: { turn: { status: 'completed', items: [{ type: 'agentMessage', text }] } } });
  };
  next();
});
`;

const lines = (t) => t.trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('回答：页面走开也答完，回来接得上；存成问答后不留；点停止才停', { timeout: 60000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl 后台回答-'));
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  fs.writeFileSync(path.join(tmp, 'package.json'), '{"type":"commonjs"}');
  const mock = path.join(tmp, 'mock codex.js');
  fs.writeFileSync(mock, MOCK);
  const data = path.join(tmp, '数据');
  const env = { ...process.env, VIBE_LEARNING_HOME: data, VIBE_LEARNING_PORT: String(port), VIBE_LEARNING_NO_OPEN: '1', VIBE_LEARNING_NO_WARM: '1', VIBE_LEARNING_CODEX: mock, VIBE_LEARNING_BACKEND: 'codex' };
  const server = spawn(process.execPath, [path.join(here, 'serve.mjs'), 'run'], { env, stdio: 'ignore', windowsHide: true });
  const base = 'http://127.0.0.1:' + port;
  const headers = { Origin: base, 'Content-Type': 'application/json' };
  try {
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = (await fetch(base + '/__vl')).ok; } catch { await sleep(100); }
    }
    assert.ok(ready, '服务起来了');
    const { slug } = await (await fetch(base + '/api/new', { method: 'POST', headers, body: JSON.stringify({ q: '问题' }) })).json();
    const api = base + '/' + slug + '/api/';
    const pending = (id) => path.join(data, slug, 'data', 'pending', id + '.json');
    const state = async () => (await fetch(api + 'job')).json();
    const ask = (id, signal) => fetch(api + 'ask', { method: 'POST', headers, signal, body: JSON.stringify({ turns: [{ role: 'user', content: '慢慢答' }], job: { qa: { id, at: '2026-12-14T00:00:00Z', q: '问 ' + id, thread: 'n1' }, card: true } }) });
    // 收到第一个字就走开（像切回首页那样断开连接）
    const askAndLeave = async (id) => {
      const ctl = new AbortController();
      const r = await ask(id, ctl.signal);
      assert.equal(r.status, 200);
      const reader = r.body.getReader();
      await reader.read();
      ctl.abort();
      await reader.read().catch(() => null);
    };

    // 1. 走开以后还在答；回来接上：先拿到已经答了的，再接着收到答完
    await askAndLeave('j1');
    await sleep(300);
    let st = await state();
    assert.equal(st.running?.qa?.id, 'j1', '走开以后还在答');
    assert.equal(st.running.card, true);
    assert.ok(fs.existsSync(pending('j1')), '答的过程存下来了');
    // 同一个项目，答完之前不接第二问
    assert.equal((await ask('j0')).status, 409);
    const follow = lines(await (await fetch(api + 'job-stream?id=j1')).text());
    const end = follow.pop();
    assert.equal(end.done, true);
    assert.equal(end.text, PARTS.join(''));
    assert.equal(follow.map((l) => l.delta ?? '').join(''), PARTS.join(''), '接上时先补上之前的字，不重不漏');
    st = await state();
    assert.equal(st.running, null);
    assert.equal(st.pending.length, 1, '答完了，等页面排成问答');

    // 2. 页面把它存成问答：答的过程不留
    const put = await fetch(api + 'doc?path=qa/j1', { method: 'PUT', headers, body: JSON.stringify({ id: 'j1', q: '问 j1', at: '2026-12-14T00:00:00Z', blocks: [] }) });
    assert.equal(put.status, 200);
    assert.ok(!fs.existsSync(pending('j1')));
    assert.deepEqual((await state()).pending, []);

    // 3. 走开、一直没回来：答完存着，页面下次打开时拿到全文和这一问的记录
    await askAndLeave('j2');
    for (let i = 0; i < 60 && (await state()).running; i++) await sleep(100);
    st = await state();
    assert.equal(st.pending.length, 1);
    assert.equal(st.pending[0].qa.id, 'j2');
    assert.equal(st.pending[0].qa.thread, 'n1');
    assert.equal(st.pending[0].text, PARTS.join(''));
    assert.equal(st.pending[0].error, undefined);
    // 页面没排出东西时可以扔掉
    await fetch(api + 'job?id=j2', { method: 'DELETE', headers: { Origin: base } });
    assert.deepEqual((await state()).pending, []);

    // 4. 点停止：真的停，什么都不留
    const r3 = await ask('j3');
    await sleep(300);
    assert.equal((await fetch(api + 'stop?id=j3', { method: 'POST', headers, body: '{}' })).status, 200);
    const last = lines(await r3.text()).pop();
    assert.equal(last.error, 'cancelled');
    st = await state();
    assert.equal(st.running, null);
    assert.deepEqual(st.pending, []);
    assert.ok(!fs.existsSync(pending('j3')));

    // 5. 写着「还在答」、服务里却没有（服务中途被关了）：当成答到一半
    fs.mkdirSync(path.dirname(pending('j4')), { recursive: true });
    fs.writeFileSync(pending('j4'), JSON.stringify({ qa: { id: 'j4', q: '问 j4' }, text: '答到一半', running: true }));
    st = await state();
    assert.equal(st.pending[0].error, 'interrupted');
    assert.equal(st.pending[0].text, '答到一半');
  } finally {
    try { execFileSync(process.execPath, [path.join(here, 'serve.mjs'), 'stop'], { env, windowsHide: true }); } catch { server.kill(); }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
