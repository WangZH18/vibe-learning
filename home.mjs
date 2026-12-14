// 数据目录（学习记录）放哪：
//   1. 环境变量 VIBE_LEARNING_HOME（旧名 VISUAL_LEARNING_HOME 也认）
//   2. 程序目录里的 data-home.txt（安装时写入，一行，一个绝对路径）
//   3. 默认 ~/.vibe-learning/
// 第 2 条让不设环境变量的启动方式（快捷方式、别的工具直接跑 serve.mjs）也找到同一个目录；
// Windows 上可以把学习记录放到 D 盘等任意位置，不必在 C 盘。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
export const HOME_FILE = 'data-home.txt';

export function readHomeFile(appDir = APP_DIR) {
  let text;
  try { text = fs.readFileSync(path.join(appDir, HOME_FILE), 'utf8'); } catch { return ''; }
  const line = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((s) => s.trim()).find(Boolean) || '';
  return path.isAbsolute(line) ? line : '';
}

export function dataHome(env = process.env, appDir = APP_DIR) {
  return env.VIBE_LEARNING_HOME || env.VISUAL_LEARNING_HOME || readHomeFile(appDir) || path.join(os.homedir(), '.vibe-learning');
}

export function writeHomeFile(dir, appDir = APP_DIR) {
  if (!path.isAbsolute(dir)) throw new Error('数据目录要写完整路径：' + dir);
  fs.writeFileSync(path.join(appDir, HOME_FILE), dir + '\n', 'utf8');
}
