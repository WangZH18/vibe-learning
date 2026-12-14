# 这个 fork 是什么

基于 [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning)（MIT），给 [research-lockstep](https://github.com/WangZH18/research-lockstep) 用。改动尽量小，能回馈上游的单独成提交。

仓库原名 WangZH18/vibe-learning，2026-12-14 改名 vibe-learning-research，免得和原版同名。旧地址 GitHub 会自动跳转，所以旧版的「更新 Vibe Learning」照样能升级；skill 名、`$vibe-learning` 命令、程序文件夹和 skill 文件夹都不改，已装好的不用动。

## 出处

| 提交 | 内容 | 来源 |
| --- | --- | --- |
| 上游历史 | 原版 | Tasihi89，截至 a3c73c5（2026-11-18） |
| 移植 Windows 支持 | `platform.mjs`、`windows/setup.mjs`、`install.ps1`、`test/windows.test.mjs`、`serve.mjs` 等 | yone（[chimestone/vibe-learning@d5a950c](https://github.com/chimestone/vibe-learning/commit/d5a950c4c8fc8ee196e20ab36d2faf559d064bb7)），MIT；去掉了预打包 ZIP |
| 数据目录可放任意盘 | `home.mjs`、`data-home.txt`、`install.ps1 -DataDir` | 本 fork |
| 导入项目和论文 | `import.mjs`、`home.html` 的「＋ 文件夹」「＋ 文件」、`serve.mjs` 的 `api/upload`、`api/pick-folder`、`api/prepare`、`topic-spec.md` 最后一节；PDF 转文字用 PDF.js 4.0.379（Apache-2.0，`vendor/pdfjs/`） | 本 fork |
| Codex 后端 | `serve.mjs` 的 `startCodex()`、`platform.mjs` 的 `codexCommand()` / `pickBackend()` | 改写自上游 `codex` 分支（[Tasihi89/vibe-learning@3f87bd5](https://github.com/Tasihi89/vibe-learning/commit/3f87bd5)，1.1.0-codex），MIT；本 fork 加了自动检测、Windows 寻址和关进程 |

## 进度（research-lockstep 的 W1、W2）

- [x] 以上游为基础建 fork，保留上游历史
- [x] 移植 chimestone 的 Windows 提交并注明出处
- [x] 数据目录：`VIBE_LEARNING_HOME` > `data-home.txt` > `~/.vibe-learning/`；Windows 安装时问一次，默认不在 C 盘
- [x] `npm test`：`test/home.test.mjs` 各平台都跑；`test/windows.test.mjs` 只在 Windows 上跑（Linux 上跳过）
- [ ] **待在真 Windows 上验收**（W1 验收标准）：`install.ps1` 安装、打开、问答、复述都能用；数据不在 C 盘。步骤见下
- [x] W2：Codex 后端（自动检测 claude / codex；`settings.json` 的 `backend` 或 `install.ps1 -Backend` 可指定；只装 Codex 也能安装）。`test/codex.test.mjs` 用假的 `codex app-server` 测开题、流式问答和权限参数，各平台都跑；真 Codex 0.177.4 实测协议参数被接受（云端网络不通 OpenAI，没跑到出答案）
- [ ] **W2 待在真 Windows + 真 Codex 上验收**：能问答、能复述、图能画出来；步骤见下
- [x] 导入项目和论文：首页带上文件夹（只记路径）或文件（传进 `uploads/`），PDF 转成文字放进 `pdf-text/`（Codex 读不了 PDF，Claude Code 读文字也更快），开题先读资料、写项目地图。`test/import.test.mjs` 各平台都跑
- [ ] **导入待在真 Windows 上验收**：「＋ 文件夹」能弹出系统窗口（弹不出时能粘贴路径）、中文路径、拖进论文 PDF、开题写出 `files/项目地图.md`、第一个回答讲清全貌
- [x] 一键更新、在 Codex 里一句话打开：`update.mjs`（Windows 的「更新 Vibe Learning」快捷方式）、`skill.mjs`（安装时登记 skill）、`serve.mjs --ask`。`test/update.test.mjs`、`test/ask.test.mjs` 各平台都跑
- [ ] **待在真 Windows + Codex 桌面应用上验收**：双击「更新 Vibe Learning」能用浏览器下好并装进原文件夹；新开 Codex 对话说「用 vibe-learning 讲讲这个文件夹」能打开学习页

## 安装位置、更新、在 Codex 里打开

- **程序放哪都行**：`install.ps1` 认它自己所在的文件夹，文件夹叫什么都可以。
- **更新不用删、不用改名**：`update.mjs` 把新版直接写进现在的程序文件夹。新版从哪来：git 克隆的就 `git pull`；命令里给了 ZIP 或文件夹就用它；GitHub 上能直接下载（仓库公开时）就下载；都不行就用浏览器打开 `https://github.com/WangZH18/vibe-learning/archive/refs/heads/main.zip`（私有仓库，浏览器里登录着 GitHub 才下得了），等新的 ZIP 出现在「下载」文件夹里，读完删掉（以前下好的不用，可能是旧版）。先跟现在的文件比，一个都没变就说已是最新版，不关服务、不重做入口。GitHub 的 ZIP 注释里是提交号，记进 `.vl-version`。窗口里只显示几行 ✓，子进程的输出出错时才显示。装了哪些文件记在 `.vl-files`，下次只删这里面、新版又没有的；`data-home.txt`、`data/`、`local/`、`work/`、启动入口不碰。装完用新版的 `setup.mjs` 重做入口、重新登记 skill（上次入口里写的 `$env:...` 设置照用），服务原来开着就重启。
- **skill**：程序可以在 `D:\`，skill 目录只放 SKILL.md 的副本（开头一行写明程序文件夹）和 `app-dir.txt`。Codex 读 `~/.agents/skills/`，Claude Code 读 `~/.claude/skills/`。research-lockstep 的 `vl.mjs` 也从 `app-dir.txt` 找程序、从程序的 `data-home.txt` 找数据目录。
- **`node serve.mjs --ask [问题] [--with <路径>]…`**：skill 用的那条命令。开服务、`POST /api/new`（`folders` 就是 `--with` 给的路径）、打开 `/<项目>/?ask=<第一句话>`。Windows 上问题放在参数里，不走标准输入（Windows PowerShell 5.1 往程序的标准输入送中文会变成问号）。
- **Codex 的沙箱**：Codex 在沙箱里跑命令时，开起来的服务也在沙箱里，连不上 AI、写不了学习记录，所以 SKILL.md 让它为这一条命令申请在沙箱外运行（会问用户）。

## 用哪个 AI

数据目录 `settings.json` 的 `backend`（`"claude"` / `"codex"`）> 环境变量 `VIBE_LEARNING_BACKEND` > 装了哪个用哪个（都装了用 Claude Code）。每次提问都重新看，改了不用重启。Codex 还认 `settings.json` 的 `model`、`fastEffort` / `deepEffort` / `effort`、`fastTier`，见下一节。

## 回答速度（Codex）

一个回答的时间几乎全在模型那边（想、搜、写），本机能省的只有零点几秒。所以：

- **快 / 深入**：提问框旁边的开关（只在用 Codex 时出现）。快 = 思考力度 medium + 搜存好的网页（`cached`）；深入 = high + 现抓网页（`live`，或照 `config.toml`）。`settings.json` 可改：`"fastEffort": "low"` 更快，`"deepEffort": "xhigh"` 更深；`"effort"` 写了两档都用它。
- **预热**：服务总备着一个启动好的 `codex app-server`，提问时直接用，答完在后台再备一个；起好半小时换新的。`VIBE_LEARNING_NO_WARM=1` 关掉。
- **加急**：`settings.json` 写 `"fastTier": true`，请求里带 `service_tier: "priority"`（OpenAI 的 Fast mode，更快、更贵）。接口不认就自动关掉再问一次，记进 `server.log`。
- **看时间花在哪**：每个回答在 `server.log` 记一行「回答用时」。`node bench.mjs`（加 `--all` 多测力度 low、不搜两档，`--times 3` 每档问三遍）用你自己的接口实测，列成表；会花额度。

## Codex 和 Claude Code 的权限差别（老实说）

| | Claude Code | Codex |
| --- | --- | --- |
| 上网查 | WebSearch、WebFetch | 网页搜索工具；命令行不能联网 |
| 读文件 | 只给读文件工具，只读项目文件夹和 `sources` | 没有单独的读文件工具，靠只读命令读；沙箱**不限制读哪里**，「只读项目文件夹」只靠提示词要求 |
| 写文件 | 只能写 `files/` | 沙箱只让写 `files/`（工作目录）和系统临时目录 |
| 运行命令 | 不能 | 能运行命令（为了读文件），但在沙箱里：不能联网、只能写上面两处；提示词要求只用只读命令 |
| 其他 | 关掉 MCP、hook、记忆 | 关掉 MCP、技能、插件、浏览器、电脑控制、子任务等；会话不存记录；它要权限一律拒绝 |

找 Codex：`VIBE_LEARNING_CODEX` / `install.ps1 -Codex <路径>` > PATH 里的 codex（npm、pnpm 垫片也认）> Codex 桌面应用自带的（`Get-AppxPackage OpenAI.Codex` 的 `app\resources\codex.exe`，再看 `%LOCALAPPDATA%\OpenAI\Codex\bin`）> VS Code 插件自带的。不用另外 npm 装。

网页搜索：默认开着。快档用 `cached`，深入档跟平时的 Codex 一样（`config.toml` 的 `web_search` 写了 cached / indexed / live 就照它，写了 disabled 就不搜）。`settings.json` 写 `"webSearch": false` 可以关掉；还没写出字就因为网页搜索报错时，会换一种（cached ↔ live）再试，都不行就关掉，并记进 `server.log`；明说是网页搜索的错，这次服务运行期间就不再试那一种。用自定义接口时 `codex login status` 会说没登录，不影响。

Windows 上 Codex 的沙箱要先设置一次（在终端里运行一次 `codex`，照提示设置）。没设置好时服务会在 `server.log` 里记一句。

## Windows 验收步骤

1. 装好 Node.js 18+ 和 Claude Code（`claude auth login`）或 Codex（`npm i -g @openai/codex`，`codex login`）。两个都装了想用 Codex，第 3 步加 `-Backend codex`。
2. 把本仓库克隆到比如 `D:\VibeLearning\app`。
3. PowerShell 里进这个目录：`powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -DataDir D:\VibeLearning\data`
4. 双击 `Vibe Learning.lnk`，新建一个学习项目，问一个问题，做一次复述。
5. 看 `D:\VibeLearning\data` 下有新项目文件夹，`C:\Users\<你>\.vibe-learning` 不存在或没变。
6. `npm test` 全部通过（包括 Windows 测试）。
7. 双击程序文件夹里的「更新 Vibe Learning」：浏览器下载 ZIP，窗口里显示装好了；程序文件夹名字没变，`data-home.txt` 还在，学习记录没动。再双击一次，说已经是最新版。
8. 新开一个 Codex 对话，说「用 vibe-learning 讲讲 <某个文件夹或 PDF>」：Codex 申请在沙箱外运行一条 `node ... serve.mjs --ask ...`，同意后浏览器打开学习页，自己开始讲。
