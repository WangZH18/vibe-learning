---
name: vibe-learning
description: 打开 Vibe Learning：在本机浏览器里学东西，问一句，AI 边讲边画图讲给你听，也能讲用户自己的论文、代码、项目文件夹。用户说「$vibe-learning」「/vibe-learning」「打开 Vibe Learning」「用 vibe-learning 讲讲 X」「用 vibe-learning 讲讲这篇论文 / 这个文件夹 / 这段代码」「我想学 X」「更新 Vibe Learning」「Vibe Learning 打不开 / 报错」「卸载 Vibe Learning」时使用。
---

# Vibe Learning

`$VL` 是 Vibe Learning 的程序文件夹：这份 SKILL.md 旁边有 `serve.mjs`，就是这个文件夹；没有的话，用上面「程序文件夹」那一行写的路径（安装时写的）。学是在浏览器的网页里学，你（Claude Code 或 Codex）只负责打开、开项目、更新、修问题。跟用户说话用中文、用大白话，不讲技术细节，除非他问。

命令里的 `node` 找不到时：Windows 上请他装 Node.js 18 或以上；Mac 上换成 `~/.vibe-learning/_node/bin/node`。

**权限**：下面的命令会在后台开本机服务（`http://127.0.0.1:4178`）、写学习记录、打开浏览器，更新时还要上网。你的命令跑在沙箱里的话，这几条要在沙箱外运行：只为这一条命令申请（说明是为了打开 Vibe Learning），他同意了再跑。在沙箱里开起来的服务连不上 AI、写不了学习记录。

## 讲讲 X、讲讲这篇论文 / 这个文件夹

```
node "$VL/serve.mjs" --ask "<他的原话>" --with "<文件或文件夹的完整路径>"
```

- 命令会开好服务、建一个学习项目、在浏览器里打开学习页，页面自己开始回答。告诉他回答在浏览器里，一般一两分钟写完。浏览器没自己打开，就把命令最后打印的地址给他。
- `--with` 是要它讲的东西：论文 PDF、代码文件夹、笔记，可以写好几个（每个前面一个 `--with`，最多 8 个）。页面上的 AI 只读、不改这些文件。没有要讲的文件就不写 `--with`。
  - 他说「这个文件夹」「这个项目」「这个仓库」：一般是你现在的工作目录，写它的完整路径。
  - 他说「这篇论文」「这个文件」：找到他指的那个文件。拿不准是哪个，先问一句。
- 问题照他的原话写。只给了文件、没说想问什么，可以不写问题，它会先带他把资料整体过一遍。
- **Windows（PowerShell）**：用单引号包住原话，原话里的单引号写两遍（`''`）；原话里的英文双引号 `"` 换成中文引号“”（Windows PowerShell 5.1 传给程序时会弄丢英文双引号）。例如：
  ```
  node "D:\VibeLearning\app\serve.mjs" --ask '这篇论文的第 3 节在讲什么' --with "D:\papers\xxx.pdf"
  ```
- **Mac、Linux**：原话里有引号、换行时，从标准输入给：
  ```
  node "$VL/serve.mjs" --ask --with "<路径>" <<'VIBE_QUESTION_END'
  <他的原话>
  VIBE_QUESTION_END
  ```
- 他在用 research-lockstep（科研项目里有 `research.json`）、想讲的是某个科研阶段：照 research-lockstep 的 `scripts/vl.mjs open` 来，不用这里的命令。

## 打开首页

```
node "$VL/serve.mjs"
```

服务没开就在后台开起来，再在浏览器里打开首页。Mac 上也可以 `open -a "Vibe Learning"`（它会带上登录 shell 里的代理设置）。Windows 上也可以双击程序文件夹里的「Vibe Learning」快捷方式。

打开以后，用一两句话告诉他首页在浏览器里开好了。他是第一次用、或者问怎么用，照下面「怎么用」讲给他。

## 怎么用（讲给他听）

- 在首页写一句想学的东西，按回车。AI 一边讲一边画图；有先后的事，图会分几页，点「下一步」往下翻。也可以带上文件夹或文件，让它讲自己的论文、代码。
- 哪一段没看懂，用鼠标选中它，点「问 AI」，问答会挂在旁边；还能在旁边接着追问，或者点开成一整页。
- 想看看自己懂没懂：鼠标移到回答上，点右上角的复述图标，用自己的话讲一遍，AI 会把他讲的画出来、帮他改对。改好的图能收进首页的「思维模型」。
- 用的是他自己 Claude Code 或 Codex 的额度，每个回答都认真想，比平时聊天花得多。学习记录只存在这台电脑上（数据目录，见下）。

数据目录（学习记录）：`$VL/data-home.txt` 里写的那个文件夹；没有这个文件就是 `~/.vibe-learning/`。

## 更新

- **Windows**：
  ```
  node "$VL/update.mjs"
  ```
  它可能要等几分钟（等浏览器下载），给这条命令足够长的超时，比如 15 分钟。也可以让他自己双击程序文件夹里的「更新 Vibe Learning」。它把最新版直接装进程序文件夹，不用删旧的、不用解压改名；学习记录、设置、快捷方式都不动，跑完会重新登记 skill。仓库是私有的，它会用浏览器打开下载地址（浏览器里登录着 GitHub 就能下），下好自己接着装。他已经下好了 ZIP，就 `node "$VL/update.mjs" "<ZIP 的路径>"`。程序文件夹是 git 克隆的，它会用 `git pull`。
- **Mac**：`bash "$VL/install.sh"`。

跑完把最后几行的结果告诉他。Codex 开着的话，新开一个对话才会读到新版的 skill。

## 让它能读电脑上的文件

页面上的 AI 默认只读得到每个学习项目自己的文件夹和用 `--with`（或首页输入框里的「文件夹」）给它的资料。他想让它随便讲自己电脑上的代码、软件、设置时，先用一句话说清：打开以后它能读这台电脑上的所有文件；它也会上网查资料，网页里万一藏着骗 AI 的话，可能被骗去读私人文件。他同意了，在数据目录的 `settings.json` 里写 `{"readAnywhere": true}`（文件已经有别的内容就只加这一项），下一次提问起生效。想关掉，删掉这一项。

## 出问题

- **首页打不开**：运行 `node "$VL/serve.mjs" run` 看它说什么（端口改过就带上同样的 `VIBE_LEARNING_PORT`）；日志在数据目录的 `server.log`。端口被占了，告诉他是哪个程序占的。
- **页面上说找不到 claude / codex**：重新安装一次（Windows：在 `$VL` 里运行 `powershell -ExecutionPolicy Bypass -File .\install.ps1`；Mac：`node "$VL/setup.mjs"`）。Windows 上可以用 `install.ps1 -Codex <codex.exe 的完整路径>` 或 `-Backend codex` 指定。
- **没有登录、连不上**：先看他平时的 Claude Code 或 Codex 自己能不能正常回答。上网要开代理的，让他打开代理，再重新打开 Vibe Learning（先 `node "$VL/serve.mjs" stop`）。
- **Windows 上用 Codex，回答一直出不来**：Codex 的沙箱要先设置一次，日志里会写；让他在终端里运行一次 `codex`，照提示设置。
- **用量到上限**：等额度恢复再问。

## 卸载

先 `node "$VL/serve.mjs" stop`，再删掉启动入口（Windows：程序文件夹里的快捷方式；Mac：「应用程序」里的 `Vibe Learning.app` 和桌面上的「Vibe Learning」）、`$VL` 这个文件夹，以及 `~/.agents/skills/vibe-learning`、`~/.claude/skills/vibe-learning` 里安装时写的 skill（有 `app-dir.txt` 的才是）。学习记录在数据目录，要不要删问他。

## 改它

想改页面、回答的样子，或者换成别的 AI，在 `$VL` 里开一个会话，先读 `AGENTS.md`。
