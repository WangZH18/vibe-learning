import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { claudeSync, codexSync, backendsFound, saveBackendChoice } from '../platform.mjs';
import { dataHome, readHomeFile, writeHomeFile } from '../home.mjs';

const here = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export function setupWindows() {
  const found = backendsFound();
  if (!found.claude && !found.codex) throw new Error('找不到 Claude Code（claude），也找不到 Codex（codex）。在 PowerShell 里运行 (Get-Command codex).Source 看 codex 在哪，再运行 install.ps1 -Backend codex -Codex <那个路径>。');
  const data = path.resolve(dataHome(process.env, here));
  const backend = saveBackendChoice(data, found);
  if (backend === 'claude') {
    try {
      const status = JSON.parse(claudeSync(['auth', 'status'], { encoding: 'utf8', timeout: 20000 }));
      if (status.loggedIn === false) console.warn('Claude Code 尚未登录，请先在终端运行 claude auth login。');
    } catch { console.warn('未确认登录状态；提问前请确认 Claude Code 可用。'); }
  } else {
    try {
      const out = String(codexSync(['login', 'status'], { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe'] }));
      console.log('Codex：' + out.trim().split(/\r?\n/).pop());
    } catch { console.warn('没确认 Codex 的登录状态。用 API key 的话没关系，只要在终端里直接运行 codex 能正常回答就行。'); }
  }
  // 记进程序目录，之后不带环境变量启动（快捷方式、别的工具直接跑 serve.mjs）也用同一个目录
  if (readHomeFile(here) !== data) writeHomeFile(data, here);
  if (/^[A-Za-z]:/.test(data) && /^c:/i.test(data) && !process.env.VIBE_LEARNING_ALLOW_C) {
    console.warn('提醒：学习记录在 C 盘（' + data + '）。想换到别的盘，重新运行 install.ps1 -DataDir D:\\VibeLearning\\data。');
  }
  const appDir = process.env.VIBE_LEARNING_APP_DIR || here;
  fs.mkdirSync(data, { recursive: true });
  fs.mkdirSync(appDir, { recursive: true });
  const launcher = path.join(appDir, 'Start Vibe Learning.ps1');
  const ps = s => "'" + s.replaceAll("'", "''") + "'";
  const lines = ["$ErrorActionPreference = 'Stop'"];
  for (const key of ['VIBE_LEARNING_HOME', 'VIBE_LEARNING_PORT', 'VIBE_LEARNING_CLAUDE', 'VIBE_LEARNING_CODEX', 'VIBE_LEARNING_BACKEND', 'VIBE_LEARNING_EFFORT', 'CLAUDE_CODE_GIT_BASH_PATH']) {
    if (process.env[key]) lines.push(`$env:${key} = ${ps(process.env[key])}`);
  }
  lines.push(`Start-Process -FilePath ${ps(process.execPath)} -ArgumentList ${ps('"' + path.join(here, 'serve.mjs') + '"')} -WorkingDirectory ${ps(here)} -WindowStyle Hidden`);
  // PowerShell 5.1 需要 BOM 才能正确识别中文路径。
  fs.writeFileSync(launcher, '\ufeff' + lines.join('\r\n') + '\r\n', 'utf8');
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const shortcutDirs = [appDir, ...(process.env.VIBE_LEARNING_DESKTOP ? [process.env.VIBE_LEARNING_DESKTOP] : [])];
  for (const dir of shortcutDirs) {
    fs.mkdirSync(dir, { recursive: true });
    const link = path.join(dir, 'Vibe Learning.lnk');
    const args = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + launcher + '"';
    const script = `$ProgressPreference = 'SilentlyContinue'; $w = New-Object -ComObject WScript.Shell; $s = $w.CreateShortcut(${ps(link)}); if ((Test-Path -LiteralPath ${ps(link)}) -and $s.WorkingDirectory -ne ${ps(here)}) { Write-Output '保留其他项目的同名快捷方式'; exit 0 }; $s.TargetPath = ${ps(powershell)}; $s.Arguments = ${ps(args)}; $s.WorkingDirectory = ${ps(here)}; $s.IconLocation = ${ps(process.execPath + ',0')}; $s.Save()`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true });
  }
  if (!process.env.VIBE_LEARNING_NO_OPEN) execFileSync(process.execPath, [path.join(here, 'serve.mjs')], { windowsHide: true, stdio: 'inherit' });
  console.log(`Vibe Learning Windows 启动入口已生成：${launcher}\n双击项目里的 Vibe Learning 快捷方式即可打开。\n学习记录：${data}\n页面上的 AI：${backend === 'codex' ? 'Codex（沿用本机 Codex 的登录和默认模型，思考力度 high）' : 'Claude Code（默认请求 Opus 档位，沿用本机的模型映射和计费配置）'}。`);
}
