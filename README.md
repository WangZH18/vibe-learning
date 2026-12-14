> **致谢与声明：本仓库是 [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning) 的 fork，Vibe Learning 由原作者 Tasihi89 创作并以 MIT 协议开源，全部核心设计与代码归功于原作者。Windows 支持移植自 [chimestone/vibe-learning](https://github.com/chimestone/vibe-learning)。本 fork 新增的改动（Codex 后端、数据目录可选、配合 [research-lockstep](https://github.com/WangZH18/research-lockstep) 的科研学习功能等）见 [FORK.md](FORK.md)。为了和原版区分，本仓库名为 vibe-learning-research；程序本身仍叫 Vibe Learning，命令仍是 `$vibe-learning`。**

# Vibe Learning

中文 | [English](README.en.md)

想学什么，写一句话。AI 回答你的时候，会一边讲一边把背后的道理画成一张图：有哪几样东西、它们怎么连、背后是哪条规律。看懂了图，你就能自己往下推。

本地适配版可在 Windows 和 Mac 上运行，使用你自己的 Claude Code 或 Codex。

## 本 fork 新增的功能一览

**导入论文，排好学习路线。** 开题时按论文结构排好 4 到 8 步，问过、复述过的自动打勾；公式标注原文页码，回答末尾给出「接着可以问」。

![学习路线与公式讲解](docs/images/learning-route.png)

**原文和代码就在旁边。** 右侧栏直接看论文 PDF，也能看项目里的代码和笔记。

*论文原文*

![论文 PDF 侧栏](docs/images/paper-sidebar.png)

*代码文件*

![代码侧栏](docs/images/code-sidebar.png)

**快 / 深入两档，Claude Code 和 Codex 都能用。** 追问用「快」，难的推导用「深入」。

![快与深入](docs/images/fast-deep.png)

> 示例内容是一篇已公开发表的论文。

## Windows 本地版

需要已安装 Node.js 18+，以及 Claude Code（`claude auth login` 登录过）或 Codex（桌面应用、命令行都行，平时能正常回答就行）。不需要 WSL 或管理员权限。

把程序解压到你想放的文件夹（叫什么名字都行，比如 `D:\VibeLearning\app`），在 PowerShell 中进入这个文件夹，运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

双击程序文件夹里的 **Vibe Learning** 快捷方式打开，服务在后台运行。需要桌面快捷方式时，安装命令加 `-DesktopShortcut`；仅生成入口、不打开页面时加 `-NoOpen`。

**学习记录放哪**：安装时会问一次，默认不放 C 盘（程序装在 C 盘、电脑又有别的盘时，建议 `D:\VibeLearning\data` 这样的位置），直接回车用建议值；也可以用 `-DataDir D:\VibeLearning\data` 直接指定，加 `-Yes` 不提问。选好的位置写进程序目录的 `data-home.txt`，之后不管怎么启动都用它；环境变量 `VIBE_LEARNING_HOME` 设了就以环境变量为准。想换位置：停掉服务，把旧目录整个搬过去，再用新的 `-DataDir` 运行一次 `install.ps1`。

停止本地版：

```powershell
node serve.mjs stop
```

**在 Codex、Claude Code 里一句话打开**：安装时会把它登记成 skill（`~/.agents/skills/vibe-learning`，用过 Claude Code 的还有 `~/.claude/skills/vibe-learning`，里面写着程序在哪）。新开一个 Codex 对话，说「用 vibe-learning 讲讲这篇论文」「用 vibe-learning 讲讲这个文件夹」，或者打 `$vibe-learning`，它会开好服务、建项目、在浏览器里打开学习页。它要在沙箱外运行这条命令，会先问你，同意就行。

**更新**：双击程序文件夹里的 **更新 Vibe Learning**（或者在 Codex 里说「更新 Vibe Learning」）。新版直接装进原来的文件夹，不用删旧的、不用解压改名，学习记录、设置、快捷方式都不动。它会直接从 GitHub 下载新版；下载不了时改用浏览器打开下载地址，下好自己接着装；已经下好了 ZIP，也可以 `node update.mjs <ZIP 的路径>`。程序文件夹是 git 克隆的，就用 `git pull`。

端口默认为 `4178`，安装前可用 `VIBE_LEARNING_PORT` 修改；找不到 Claude 时，用 `VIBE_LEARNING_CLAUDE` 指定 `claude.exe` 完整路径。支持原生安装和标准 npm 安装。默认请求 Opus 档位，沿用 Claude Code 现有的模型映射和登录/计费配置。用 Codex 见 [FORK.md](FORK.md)「用哪个 AI」。

验证：`npm test` 检查 Windows 启停和问答接口；`node check.mjs <学习项目目录>` 检查页面交互，自动寻找 Chrome/Edge，也可以通过 `CHROME` 指定。`e2e.mjs` 会调用真实 Claude，消耗额度。下文的原始安装步骤仅适用于 Mac。

如果沿用的模型映射在 high 思考强度下迟迟不返回，可在安装前设置 `$env:VIBE_LEARNING_EFFORT = 'low'` 再运行安装脚本；启动入口会记住此选项。默认仍为上游的 high，降低强度可能影响复杂问题的回答质量。

![首页：写一句想学的](docs/images/home.png)

![一步步翻的图：每页出一个变化，讲它的话就画在旁边](docs/images/step.png)

![翻到最后，整张图连起来](docs/images/answer.png)

## 能做什么

- **每个回答一张 AI 自己画的图**。图上写真名字（术语），每个跟一句大白话。讲的是有先后的事，图会一页一页翻：每页出一个变化，讲它的那句话就画在旁边，像老师在白板上边讲边画。
- **哪段没看懂，选中它接着问**。问答挂在旁边的备注里，备注还能展开成一整页，里面再选中再问。
- **记着你一路是怎么问下来的**。左边的目录、顶上的地图，重点的页可以标颜色。
- **复述**：想看看自己是不是真懂了，用自己的话讲一遍。AI 把你讲的画出来，和正确的对比，改掉想错的地方。改好的图可以收进首页的「思维模型」。
- **都在你自己的电脑上**：学习记录存在本机，提问用的是你自己的 Claude Code 登录和额度。

## 安装

需要一台 Mac，装好并登录了 [Claude Code](https://claude.com/claude-code)。

**方法一（推荐）**：打开 Claude Code，把这句话发给它：

```
帮我安装 Vibe Learning：https://github.com/Tasihi89/vibe-learning
```

一两分钟就装好。装好后浏览器会自己打开首页，桌面上多一个「Vibe Learning」图标，Claude 会告诉你怎么用。

**方法二**：打开「终端」，粘贴这一行，按回车：

```
curl -fsSL https://raw.githubusercontent.com/Tasihi89/vibe-learning/main/install.sh | bash
```

### 给 Claude 看：帮用户安装时照这个做

1. 在终端运行 `curl -fsSL https://raw.githubusercontent.com/Tasihi89/vibe-learning/main/install.sh | bash`。它会确认装了 Claude Code，把程序放到 `~/.claude/skills/vibe-learning/`（同时是一个 skill，以后用户打 `/vibe-learning` 就能用），没有 18 版以上的 Node 就下载一份只给它用的（放在 `~/.vibe-learning/_node/`），再在「应用程序」里做图标、桌面放快捷方式、打开首页。不需要管理员密码。
2. 中途出错，照报错的话处理。多半是网络：上 GitHub 或 nodejs.org 要开代理的，请用户打开代理再运行一次。
3. 跑完，把最后「装好了」那一段原样转告用户。

## 怎么用

- **打开**：点桌面上的「Vibe Learning」（「应用程序」里也有，可以拖到程序坞），或者在 Claude Code 里打 `/vibe-learning`。
- **学**：在首页写一句想学的东西，按回车。有先后的事，图会分几页，点「下一步」往下翻。
- **讲你自己的项目、论文**：首页输入框里点「文件夹」选项目所在的文件夹（代码、推导文档都在里面就行，只读不改），或点「文件」、直接把论文 PDF、笔记拖进来，再写想先弄懂什么（不写就从全貌讲起）。AI 会先把资料读一遍，写好一份「项目地图」（模型、算法、哪段代码对应哪个公式），之后每个回答都照着它讲。
- **追问**：哪一段没看懂，用鼠标选中它，点「问 AI」。
- **复述**：鼠标移到回答上，点右上角的复述图标，用自己的话讲一遍。

## 要知道的

- **花的是你 Claude Code 的额度**。每个回答都用 Opus 认真想，一个回答一般要一两分钟，比平时聊天花得多。
- **学习记录**存在 `~/.vibe-learning/`，只在你的电脑上。
- **AI 能碰什么**：能上网查资料；只读得到每个学习项目自己的文件夹和你给它的资料文件夹；只能往项目的 `files/` 里存东西；不能运行命令。想让它讲你电脑上的代码、软件，在 Claude Code 里说「让 Vibe Learning 能读我电脑上的文件」（会先跟你说清楚风险）。
- 上游原版支持 Mac；本地分支的 Windows 用法见本文开头。页面和回答都是中文。

## 更新和卸载

- **更新**：Windows 双击「更新 Vibe Learning」；Mac 在 Claude Code 里说「更新 Vibe Learning」，或者再运行一次上面那行安装命令。学习记录不动。
- **卸载**：在 Claude Code 里说「卸载 Vibe Learning」。

## 想用 Codex 或别的 AI

本 fork 已经接上 Codex，见 [FORK.md](FORK.md)。想换成别的命令行 AI：整个程序只有一处在调用 AI，`serve.mjs` 里的 `startAgent()`。把这个仓库交给你的 AI，让它先读 `AGENTS.md` 的「换成别的 AI」，照着改这一个函数就行。

## 它是怎么运转的

```
浏览器里的页面  ⇄  serve.mjs（本机的小服务，127.0.0.1:4178）  ⇄  claude -p（你自己的 Claude Code）
                         │
                  ~/.vibe-learning/<项目>/：问答、资料
```

页面把问题和这一页的来龙去脉发给本机的小服务，小服务调用你电脑上的 Claude Code，回答边写边传回页面，页面边收边画。回答的格式和画图的规矩在 `answer-spec.md`，设计为什么是现在这样在 `docs/design.md`，改它之前先读 `AGENTS.md`。

## 协议

[MIT](LICENSE)。页面用到的开源库（marked、DOMPurify、KaTeX）和它们的协议见 [`vendor/`](vendor/README.md)。
