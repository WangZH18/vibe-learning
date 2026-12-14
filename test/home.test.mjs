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
