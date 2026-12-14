// 把 Vibe Learning 登记成 Codex 和 Claude Code 的 skill：在 Codex 里打 $vibe-learning、在 Claude Code 里打
// /vibe-learning，或者直接说「用 vibe-learning 讲讲这篇论文」，它们就会照 SKILL.md 开服务、开项目。
//
// 程序可以装在任意文件夹（比如 D:\VibeLearning\app），所以不把整个程序搬进 skill 目录，只在
//   ~/.agents/skills/vibe-learning/   （Codex 读这里）
//   ~/.claude/skills/vibe-learning/   （Claude Code 读这里；这台电脑用过 Claude Code，有 ~/.claude 时才写）
// 各放两个文件：SKILL.md（程序文件夹里那份的副本，开头写明程序在哪）和 app-dir.txt（一行，程序文件夹的绝对路径，
// 给 research-lockstep 这类别的工具找程序用）。安装、更新时重写，所以 SKILL.md 改了只要改程序文件夹里那份。
//
// 那个位置已经有别的东西（不是我们写的、也不是程序本身）就不动它。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SKILL_NAME = 'vibe-learning';
export const APP_DIR_FILE = 'app-dir.txt';

export function skillDirs(home = os.homedir()) {
  const dirs = [path.join(home, '.agents', 'skills', SKILL_NAME)];
  if (fs.existsSync(path.join(home, '.claude'))) dirs.push(path.join(home, '.claude', 'skills', SKILL_NAME));
  return dirs;
}

// 程序文件夹里 SKILL.md 的副本，frontmatter 后面加一行写明程序在哪
export function pointerSkill(appDir) {
  const text = fs.readFileSync(path.join(appDir, 'SKILL.md'), 'utf8').replace(/^\uFEFF/, '');
  const m = text.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  if (!m) throw new Error('SKILL.md 开头没有 --- 包起来的 name、description');
  const note = `\n> 程序文件夹 \`$VL\`：\`${appDir}\`\n>\n> 这份是安装时从程序文件夹的 SKILL.md 复制来的，每次安装、更新都会重写，要改就改那一份。\n`;
  return m[0] + note + text.slice(m[0].length);
}

const same = (a, b) => {
  try { return fs.realpathSync(a) === fs.realpathSync(b); } catch { return false; }
};

// 返回 { installed: [目录], skipped: [{ dir, why }] }
export function installSkills(appDir, home = os.homedir()) {
  appDir = path.resolve(appDir);
  const content = pointerSkill(appDir);
  const out = { installed: [], skipped: [] };
  for (const dir of skillDirs(home)) {
    if (same(dir, appDir)) continue; // Mac 上 install.sh 直接装在 ~/.claude/skills/vibe-learning，它本身就是 skill
    if (fs.existsSync(dir) && !fs.existsSync(path.join(dir, APP_DIR_FILE))) {
      out.skipped.push({ dir, why: '那里已经有别的东西' });
      continue;
    }
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'SKILL.md'), content, 'utf8');
      fs.writeFileSync(path.join(dir, APP_DIR_FILE), appDir + '\n', 'utf8');
      out.installed.push(dir);
    } catch (e) {
      out.skipped.push({ dir, why: e.message });
    }
  }
  return out;
}

export function skillReport(r) {
  const lines = [];
  if (r.installed.length) lines.push('已登记成 skill：' + r.installed.join('、') + '。在 Codex 里打 $vibe-learning（Claude Code 里打 /vibe-learning），或者直接说「用 vibe-learning 讲讲……」。Codex 开着的话，新开一个对话才看得到。');
  for (const s of r.skipped) lines.push(`没登记 skill 到 ${s.dir}：${s.why}。`);
  return lines.join('\n');
}
