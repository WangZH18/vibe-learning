# 这个 fork 是什么

基于 [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning)（MIT），给 [research-lockstep](https://github.com/WangZH18/research-lockstep) 用。改动尽量小，能回馈上游的单独成提交。

## 出处

| 提交 | 内容 | 来源 |
| --- | --- | --- |
| 上游历史 | 原版 | Tasihi89，截至 a3c73c5（2026-11-18） |
| 移植 Windows 支持 | `platform.mjs`、`windows/setup.mjs`、`install.ps1`、`test/windows.test.mjs`、`serve.mjs` 等 | yone（[chimestone/vibe-learning@d5a950c](https://github.com/chimestone/vibe-learning/commit/d5a950c4c8fc8ee196e20ab36d2faf559d064bb7)），MIT；去掉了预打包 ZIP |
| 数据目录可放任意盘 | `home.mjs`、`data-home.txt`、`install.ps1 -DataDir` | 本 fork |

## 进度（research-lockstep 的 W1、W2）

- [x] 以上游为基础建 fork，保留上游历史
- [x] 移植 chimestone 的 Windows 提交并注明出处
- [x] 数据目录：`VIBE_LEARNING_HOME` > `data-home.txt` > `~/.vibe-learning/`；Windows 安装时问一次，默认不在 C 盘
- [x] `npm test`：`test/home.test.mjs` 各平台都跑；`test/windows.test.mjs` 只在 Windows 上跑（Linux 上跳过）
- [ ] **待在真 Windows 上验收**（W1 验收标准）：`install.ps1` 安装、打开、问答、复述都能用；数据不在 C 盘。步骤见下
- [ ] W2：Codex 后端。注意：**上游已有 `codex` 分支**（3f87bd5「同步 Vibe Learning 的 Codex 版（1.1.0-codex）」），先看它再决定是合并还是自己写

## Windows 验收步骤

1. 装好 Node.js 18+ 和 Claude Code（`claude auth login`）。
2. 把本仓库克隆到比如 `D:\VibeLearning\app`。
3. PowerShell 里进这个目录：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -DataDir D:\VibeLearning\data`
4. 双击 `Vibe Learning.lnk`，新建一个学习项目，问一个问题，做一次复述。
5. 看 `D:\VibeLearning\data` 下有新项目文件夹，`C:\Users\<你>\.vibe-learning` 不存在或没变。
6. `npm test` 全部通过（包括 Windows 测试）。
