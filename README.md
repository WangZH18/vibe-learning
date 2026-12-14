

> **致谢与声明：本仓库是 [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning) 的 fork，Vibe Learning 由原作者 Tasihi89 创作并以 MIT 协议开源，全部核心设计与代码归功于原作者。Windows 支持移植自 [chimestone/vibe-learning](https://github.com/chimestone/vibe-learning)。本 fork 新增的改动（Codex 后端、数据目录可选、配合 [research-lockstep](https://github.com/WangZH18/research-lockstep) 的科研学习功能等）见 [FORK.md](FORK.md)。为了和原版区分，本仓库名为 vibe-learning-research；程序本身仍叫 Vibe Learning，命令仍是 `$vibe-learning`。**


https://github.com/user-attachments/assets/51e9e402-f587-4bc7-b6cc-d915cfd3a990


# Vibe Learning

中文 | [English](README.en.md)

想学什么，写一句话。AI 回答你的时候，会一边讲一边把背后的道理画成一张图：有哪几样东西、它们怎么连、背后是哪条规律。看懂了图，你就能自己往下推。也能把你自己的论文 PDF、代码文件夹交给它，让它对着资料一步步讲。

在 Windows 和 Mac 上运行，用你自己电脑上的 Claude Code 或 Codex 回答。页面和回答都是中文。

![首页：写一句想学的](docs/images/home.png)

## 用 Codex / Claude Code

两个装一个就行。下面按 Codex 写，Claude Code 不一样的地方单独注明。

**1. 安装时选好用哪个。** 照下面「安装」做，用 Codex 的在安装命令后面加 `-Backend codex`：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Backend codex
```

Codex 的桌面应用、命令行、VS Code 插件都行，平时能正常回答就行，不用另外 `npm install`。安装程序会自己找：PATH 里的 `codex`（npm、pnpm 装的都认）、Codex 桌面应用自带的、VS Code 插件自带的；找不到就加 `-Codex <codex.exe 的完整路径>`。

- Claude Code：不用加 `-Backend`，`claude auth login` 登录过就行；找不到时用环境变量 `VIBE_LEARNING_CLAUDE` 指定 `claude.exe` 的完整路径。两个都装了、又没写 `-Backend` 时，默认用 Claude Code。

**2. Windows 上先设置一次 Codex 的沙箱**（Claude Code 跳过这步）。在终端里运行一次 `codex`，照提示设置好。没设置的话回答会一直出不来，`server.log` 里会写原因。

**3. 在对话里一句话打开。** 安装时已经把它登记成 skill（Codex：`~/.agents/skills/vibe-learning`；Claude Code：`~/.claude/skills/vibe-learning`）。新开一个对话，这样说：

```
$vibe-learning 讲讲这篇论文 D:\papers\attention.pdf
$vibe-learning 讲讲这个文件夹里的代码 D:\code\my-project
用 vibe-learning 讲讲傅里叶变换
```

它会运行一条 `node ... serve.mjs --ask ...` 命令：开好服务、建一个学习项目、在浏览器里打开学习页，页面自己开始回答。Codex 要在沙箱外运行这条命令，会先问你，同意就行。

- Claude Code：把 `$vibe-learning` 换成 `/vibe-learning`，其余一样。

**4. 快 / 深入**（只有 Codex）。学习页提问框旁边有个开关：

| | 思考力度 | 联网搜索 | 适合 |
| --- | --- | --- | --- |
| 快 | medium | 搜存好的网页（cached），更快 | 追问、换个说法 |
| 深入 | high | 现场抓网页（live），或照你 `config.toml` 里的设置 | 难的推导、要最新资料 |

- Claude Code：没有这个开关，每个回答都用 Opus、思考力度 high，沿用你现有的模型映射和登录、计费配置。迟迟不返回时，可在安装前设置 `$env:VIBE_LEARNING_EFFORT = 'low'` 再运行安装脚本，启动入口会记住；降低力度可能影响复杂问题的回答质量。

**5. 联网搜索。** 默认开着。Codex 的深入档跟你平时一样：`~/.codex/config.toml` 里 `web_search` 写了 cached / indexed / live 就照它，写了 disabled 就不搜。你的接口不支持某种搜索、一开口就报错时，会自动换另一种再试，都不行就不搜接着答，并记进 `server.log`。

**6. 想细调，改数据目录里的 `settings.json`**（没有就新建一个），改完不用重启：

```json
{
  "backend": "codex",
  "fastEffort": "low",
  "deepEffort": "xhigh",
  "webSearch": true,
  "fastTier": false
}
```

- `backend`：用哪个 AI，`"codex"` 或 `"claude"`。
- `model`：Codex 用哪个模型（写你的 Codex 能用的模型名），不写就用你 Codex 的默认模型。
- `fastEffort` / `deepEffort`：快、深入两档的思考力度；写 `effort` 就两档都用它。
- `webSearch`：写 `false` 关掉联网搜索。
- `fastTier`：写 `true` 请求 OpenAI 的加急档（更快、更贵）；接口不支持会自动关掉。
- 除了 `backend`，这几项只对 Codex 有效。

想知道一个回答的时间花在哪：`server.log` 里每个回答记一行「回答用时」；`node bench.mjs` 用你自己的接口把快、深入各问一遍，列成表（会花额度）。

**常见问题**

- **回答一直出不来**：Codex 多半是沙箱没设置，照第 2 步做一次。不管用哪个，都先看数据目录里的 `server.log`。
- **`codex login status` 说没登录**：你用的是自己配的接口（`config.toml` 里的 `model_provider`）时会这样，不影响使用。
- **说找不到 codex / claude**：Codex 重新运行一次 `install.ps1 -Backend codex -Codex <codex.exe 的完整路径>`；Claude Code 设好 `VIBE_LEARNING_CLAUDE` 再运行一次 `install.ps1`。
- **更新后对话里还是旧的说法**：新开一个对话，它才会读到新版的 skill。
- **两者的权限差别**：Claude Code 只给读文件工具，只读得到项目文件夹和你给的资料；Codex 读文件靠运行只读命令，它的沙箱不限制读哪里，「只读项目文件夹」靠提示词要求。两者都只能往项目的 `files/` 里写。详见 [FORK.md](FORK.md)「Codex 和 Claude Code 的权限差别」。

## 能做什么

**每个回答一张 AI 自己画的图**。图上写真名字（术语），每个跟一句大白话。讲的是有先后的事，图会一页一页翻：每页出一个变化，讲它的那句话就画在旁边，像老师在白板上边讲边画。图很长时，「下一步」贴在窗口底边，键盘左右方向键也能翻。

![一步步翻的图：每页出一个变化，讲它的话就画在旁边](docs/images/step.png)

![翻到最后，整张图连起来](docs/images/answer.png)

**讲你自己的论文和项目**（本 fork 新增）。把论文 PDF、笔记拖进来，或者选一个项目文件夹（只读不改）。AI 先通读资料，写一份「项目地图」（模型、算法、哪段代码对应哪个公式），按论文结构排好 4 到 8 步的学习路线，问过、复述过的自动打勾。公式按原文排版、标出原文页码。

![学习路线与公式讲解](docs/images/learning-route.png)

**原文和代码就在旁边**（本 fork 新增）。顶栏的「原文 / 文件 / 路线」打开右侧栏：看论文 PDF、一层层翻项目文件夹、看代码和笔记。

![论文 PDF 侧栏](docs/images/paper-sidebar.png)

![代码侧栏](docs/images/code-sidebar.png)

**快 / 深入两档**（本 fork 新增，用 Codex 时才有）。追问用「快」，难的推导用「深入」。用 Claude Code 时每个回答都按深入来。

![快与深入](docs/images/fast-deep.png)

**还有：**

- **哪段没看懂，选中它接着问**。问答挂在旁边的备注里，备注还能展开成一整页，里面再选中再问。
- **记着你一路是怎么问下来的**。左边的目录、顶上的地图，重点的页可以标颜色。
- **复述**：想看看自己是不是真懂了，用自己的话讲一遍。AI 把你讲的画出来，和正确的对比，改掉想错的地方。改好的图可以收进首页的「思维模型」。
- **走开也不会断**。切回首页、关掉页面，AI 照样把这一问答完；回来时接着显示。只有点「停止」才会停。
- **删了还能找回**。删掉的项目、备注先进首页最底下的「回收站」，可以恢复，也可以彻底删除；放进去超过 30 天的会自动永久删除。

> 截图里的示例内容是一篇已公开发表的论文。

## 安装

### Windows

需要：

- Node.js 18 或以上。
- Claude Code（`claude auth login` 登录过）或 Codex（桌面应用、命令行都行，平时能正常回答就行）。用 Codex 的，安装命令加 `-Backend codex`，详见上面「用 Codex / Claude Code」。
- 不需要 WSL，也不需要管理员权限。

步骤：

1. 在本页点绿色的 **Code → Download ZIP**，把里面的文件解压到你想放的文件夹（叫什么都行，比如 `D:\VibeLearning\app`）。
2. 在 PowerShell 里进入这个文件夹，运行：

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
   ```

3. 安装时会问一次**学习记录放哪**。默认不放 C 盘（比如 `D:\VibeLearning\data`），直接回车用建议值。也可以加 `-DataDir D:\VibeLearning\data` 直接指定，加 `-Yes` 不提问。
4. 装好后，程序文件夹里多出两个快捷方式：**Vibe Learning**（打开）和 **更新 Vibe Learning**。想在桌面上也放一个，安装命令加 `-DesktopShortcut`。

### Mac

需要装好并登录了 [Claude Code](https://claude.com/claude-code)。（本 fork 的改动主要在 Windows 上测试过，Mac 上还没有实测；遇到问题欢迎提 issue。）

**方法一（推荐）**：打开 Claude Code，把这句话发给它：

```
帮我安装 Vibe Learning：https://github.com/WangZH18/vibe-learning-research
```

**方法二**：打开「终端」，粘贴这一行，按回车：

```
curl -fsSL https://raw.githubusercontent.com/WangZH18/vibe-learning-research/main/install.sh | bash
```

一两分钟就装好。浏览器会自己打开首页，「应用程序」和桌面上多一个「Vibe Learning」图标。学习记录放在 `~/.vibe-learning/`。

### 给 AI 看：帮用户安装时照这个做

- **Mac**：在终端运行 `curl -fsSL https://raw.githubusercontent.com/WangZH18/vibe-learning-research/main/install.sh | bash`。它会确认装了 Claude Code，把程序放到 `~/.claude/skills/vibe-learning/`（同时是一个 skill），没有 18 版以上的 Node 就下载一份只给它用的（放在 `~/.vibe-learning/_node/`），再做图标、放快捷方式、打开首页。不需要管理员密码。
- **Windows**：下载本仓库的 ZIP（`https://github.com/WangZH18/vibe-learning-research/archive/refs/heads/main.zip`），解压到用户选的文件夹，在里面运行 `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`。学习记录位置先问用户，再用 `-DataDir <路径> -Yes` 传进去；只装了 Codex 的加 `-Backend codex`。
- 中途出错，照报错的话处理。多半是网络：上 GitHub 或 nodejs.org 要开代理的，请用户打开代理再运行一次。
- 跑完，把最后「装好了」那一段原样转告用户。

## 怎么用

- **打开**：双击「Vibe Learning」快捷方式（Mac 上是「应用程序」或桌面上的图标）。服务在后台运行，浏览器打开首页 `http://127.0.0.1:4178/`。
- **在 Codex、Claude Code 里一句话打开**：见上面「用 Codex / Claude Code」第 3 步。
- **学**：在首页写一句想学的东西，按回车。有先后的事，图会分几页，点「下一步」或按方向键往下翻。
- **讲你自己的项目、论文**：首页输入框里点「文件夹」选项目所在的文件夹，或点「文件」、直接把论文 PDF、笔记拖进来，再写想先弄懂什么（不写就从全貌讲起）。
- **追问**：哪一段没看懂，用鼠标选中它，点「问 AI」。
- **复述**：鼠标移到回答上，点右上角的复述图标，用自己的话讲一遍。
- **关掉服务**：在程序文件夹里运行 `node serve.mjs stop`。不关也行，它一直开到关机。

## 更新和卸载

- **更新**：Windows 双击程序文件夹里的「更新 Vibe Learning」；Mac 再运行一次上面那行安装命令。也可以在 Codex、Claude Code 里说「更新 Vibe Learning」。新版直接装进原来的文件夹，不用删旧的、不用解压改名，学习记录、设置、快捷方式都不动。
  - Windows 上它先直接从 GitHub 下载；下载不了就用浏览器打开下载地址，下好后自己接着装。已经有下好的 ZIP，也可以 `node update.mjs <ZIP 的路径>`；程序文件夹是 git 克隆的，就用 `git pull`。
- **卸载**：在 Codex 或 Claude Code 里说「卸载 Vibe Learning」。它会关掉服务、删掉程序和快捷方式；学习记录要不要删，会先问你。

## 隐私和数据

- **都在你自己的电脑上**。学习记录（问答、上传的资料、画好的图）只存在本机的数据目录：Windows 是安装时选的那个文件夹（写在程序文件夹的 `data-home.txt` 里），Mac 是 `~/.vibe-learning/`。设了环境变量 `VIBE_LEARNING_HOME` 就以它为准。服务日志是数据目录里的 `server.log`。
- **换数据目录**（Windows）：先 `node serve.mjs stop`，把旧目录整个搬到新位置，再用新的 `-DataDir` 运行一次 `install.ps1`。
- **AI 能碰什么**：能上网查资料；只读得到每个学习项目自己的文件夹和你给它的资料文件夹（只读不改）；只能往项目的 `files/` 里存东西；页面里的 AI 不运行命令。想让它讲你电脑上别处的代码、软件，在 Codex 或 Claude Code 里说「让 Vibe Learning 能读我电脑上的文件」（会先跟你说清楚风险）。用 Codex 时权限上和 Claude Code 有些差别，见 [FORK.md](FORK.md)。
- **花的是你自己的额度**。提问用的是你自己 Claude Code 或 Codex 的登录和额度。每个回答都认真想，一般要一两分钟，比平时聊天花得多；用 Codex 时可以切到「快」档，更快、更省。

## 高级设置

- 端口默认 `4178`，安装前可用环境变量 `VIBE_LEARNING_PORT` 修改。
- 用哪个 AI、找不到 Codex / Claude、思考力度、回答速度，见上面「用 Codex / Claude Code」。
- 自检：`npm test` 检查启停、问答接口和更新；`node check.mjs <学习项目目录>` 用 Chrome/Edge 检查页面交互（可用 `CHROME` 指定浏览器）；`e2e.mjs` 会调用真实的 AI，消耗额度。

## 想用别的 AI

本 fork 已经接上 Codex。想换成别的命令行 AI：整个程序只有一处在调用 AI，`serve.mjs` 里的 `startAgent()`。把这个仓库交给你的 AI，让它先读 `AGENTS.md` 的「换成别的 AI」，照着改这一个函数就行。

## 它是怎么运转的

```
浏览器里的页面  ⇄  serve.mjs（本机的小服务，127.0.0.1:4178）  ⇄  Claude Code 或 Codex（你自己的）
                         │
                  数据目录/<项目>/：问答、资料
```

页面把问题和这一页的来龙去脉发给本机的小服务，小服务调用你电脑上的 Claude Code 或 Codex，回答边写边传回页面，页面边收边画。回答的格式和画图的规矩在 `answer-spec.md`，设计为什么是现在这样在 `docs/design.md`，改它之前先读 `AGENTS.md`。本 fork 改了哪些、出处在哪，见 [FORK.md](FORK.md)。

## 协议

[MIT](LICENSE)。页面用到的开源库（marked、DOMPurify、KaTeX）和它们的协议见 [`vendor/`](vendor/README.md)。
