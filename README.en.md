> **Credits and notice: this repository is a fork of [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning). Vibe Learning was created by its original author Tasihi89 and released under the MIT License; all core design and code are credited to the original author. Windows support is ported from [chimestone/vibe-learning](https://github.com/chimestone/vibe-learning). The changes added in this fork (Codex backend, choosable data folder, research-learning features for [research-lockstep](https://github.com/WangZH18/research-lockstep), and more) are listed in [FORK.md](FORK.md). To tell it apart from the original, this repository is named vibe-learning-research; the app itself is still called Vibe Learning and the command is still `$vibe-learning`.**

# Vibe Learning

[中文](README.md) | English

Write one sentence about what you want to learn. While the AI answers, it draws the idea behind it as a picture: what the pieces are, how they connect, and which rule drives them. Once you understand the picture, you can reason onward on your own.

This local edition runs on Windows and Mac, using your own Claude Code or Codex. The interface and answers are in Chinese.

## What this fork adds

**Import a paper and get a learning route.** At the start it lays out 4 to 8 steps that follow the paper's structure; steps you've asked about or retold are ticked automatically. Formulas cite the page in the original paper, and each answer ends with "you could ask next".

![Learning route and formula explanation](docs/images/learning-route.png)

**The paper and the code sit right beside it.** The right sidebar shows the paper PDF, as well as your project's code and notes.

*The paper*

![Paper PDF sidebar](docs/images/paper-sidebar.png)

*A code file*

![Code sidebar](docs/images/code-sidebar.png)

**Fast and deep modes, with either Claude Code or Codex.** Use "fast" for follow-ups and "deep" for hard derivations.

![Fast and deep](docs/images/fast-deep.png)

> The example content is a published paper.

## Windows local edition

Requires Node.js 18+, plus Claude Code (logged in with `claude auth login`) or Codex (desktop app or CLI, as long as it normally answers). No WSL or admin rights needed.

Unzip the program into any folder you like (for example `D:\VibeLearning\app`), open PowerShell in that folder and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

Double-click the **Vibe Learning** shortcut in the program folder to open it; the service runs in the background. Add `-DesktopShortcut` to the install command for a desktop shortcut, or `-NoOpen` to create the entry points without opening the page.

**Where learning data goes**: the installer asks once and by default avoids the C drive (if the program is on C and the computer has another drive, it suggests something like `D:\VibeLearning\data`); press Enter to accept. You can also pass `-DataDir D:\VibeLearning\data` directly, and `-Yes` to skip the question. The chosen location is written to `data-home.txt` in the program folder and used however the app is started; if the `VIBE_LEARNING_HOME` environment variable is set, it wins. To move it: stop the service, move the whole old folder, then run `install.ps1` again with the new `-DataDir`.

Stop the local edition:

```powershell
node serve.mjs stop
```

**Open it with one sentence in Codex or Claude Code**: the installer registers it as a skill (`~/.agents/skills/vibe-learning`, plus `~/.claude/skills/vibe-learning` if you've used Claude Code, which records where the program is). In a new Codex chat, say "use vibe-learning to explain this paper", "use vibe-learning to explain this folder", or type `$vibe-learning`; it starts the service, creates the project and opens the learning page in your browser. It needs to run that command outside the sandbox and will ask you first; just approve.

**Update**: double-click **更新 Vibe Learning** (Update Vibe Learning) in the program folder, or say "update Vibe Learning" in Codex. The new version installs into the same folder: nothing to delete, unzip or rename, and your learning data, settings and shortcuts stay untouched. It downloads the new version straight from GitHub; if that fails it opens the download link in your browser and continues once the download finishes. If you already have the ZIP, run `node update.mjs <path to ZIP>`. If the program folder is a git clone, just `git pull`.

The port defaults to `4178`; set `VIBE_LEARNING_PORT` before installing to change it. If Claude can't be found, point `VIBE_LEARNING_CLAUDE` at the full path of `claude.exe`. Both the native and the npm installs of Claude Code are supported. By default it asks for the Opus tier and follows your existing Claude Code model mapping and login/billing setup. For Codex, see "用哪个 AI" (which AI) in [FORK.md](FORK.md).

Checks: `npm test` tests Windows start/stop and the Q&A API; `node check.mjs <learning project dir>` tests the page's interactions, finding Chrome/Edge automatically (or set `CHROME`). `e2e.mjs` calls the real Claude and uses quota. The original install steps further down are for Mac only.

If your model mapping takes too long to answer at high reasoning effort, set `$env:VIBE_LEARNING_EFFORT = 'low'` before running the installer; the launcher remembers it. The default is still upstream's high, and lowering it may hurt answers to hard questions.

![Home page: write one sentence about what to learn](docs/images/home.png)

![The picture, step by step: each page adds one change, with its explanation drawn beside it](docs/images/step.png)

![On the last page, the whole picture comes together](docs/images/answer.png)

## What it does

- **Every answer comes with a picture the AI draws itself.** The picture uses the real names (terms), each with a plain-language line. For anything with an order, the picture flips page by page: each page adds one change with its explanation drawn right next to it, like a teacher drawing on a whiteboard while talking.
- **Select any part you don't get and keep asking.** Follow-ups hang as notes beside the answer, and a note can open into a full page where you can select and ask again.
- **It remembers how your questions branched.** A table of contents on the left and a map at the top; you can colour-mark key pages.
- **Retell**: to check whether you really understand, explain it in your own words. The AI draws what you said, compares it with the correct picture, and fixes what you got wrong. The corrected picture can be saved into "mental models" on the home page.
- **All on your own computer**: learning records stay on your machine, and questions use your own Claude Code login and quota.

## Install (Mac)

Requires a Mac with [Claude Code](https://claude.com/claude-code) installed and logged in.

**Option 1 (recommended)**: open Claude Code and send it:

```
帮我安装 Vibe Learning：https://github.com/Tasihi89/vibe-learning
```

("Install Vibe Learning for me: …") It takes a minute or two. When done, the browser opens the home page, a "Vibe Learning" icon appears on the desktop, and Claude tells you how to use it.

**Option 2**: open Terminal, paste this line and press Enter:

```
curl -fsSL https://raw.githubusercontent.com/Tasihi89/vibe-learning/main/install.sh | bash
```

### For Claude: follow this when installing for a user

1. Run `curl -fsSL https://raw.githubusercontent.com/Tasihi89/vibe-learning/main/install.sh | bash` in the terminal. It checks that Claude Code is installed, puts the program in `~/.claude/skills/vibe-learning/` (which is also a skill, so the user can type `/vibe-learning` later), downloads a private copy of Node into `~/.vibe-learning/_node/` if Node 18+ is missing, then makes an icon in Applications, puts a shortcut on the desktop and opens the home page. No admin password needed.
2. If something fails, follow the error message. It's usually the network: if GitHub or nodejs.org needs a proxy, ask the user to turn it on and run again.
3. When it finishes, pass the final "装好了" (installed) section to the user as is.

## How to use it

- **Open**: click "Vibe Learning" on the desktop (it's also in Applications and can go in the Dock), or type `/vibe-learning` in Claude Code.
- **Learn**: write what you want to learn on the home page and press Enter. For anything with an order, the picture is split into pages; click "下一步" (next) to flip.
- **Learn your own project or paper**: in the home page input, click "文件夹" (folder) to pick the project folder (code and derivation notes inside is enough; read-only, nothing is changed), or click "文件" (file) or drag in a paper PDF or notes, then write what you want to understand first (or leave it blank to start from the big picture). The AI reads the material first and writes a "project map" (model, algorithm, which code matches which formula), and every answer follows it.
- **Ask a follow-up**: select the part you don't get and click "问 AI" (ask AI).
- **Retell**: hover over an answer, click the retell icon at the top right, and explain it in your own words.

## Good to know

- **It uses your Claude Code quota.** Every answer is thought through with Opus and usually takes a minute or two, more than ordinary chat.
- **Learning records** are stored in `~/.vibe-learning/`, only on your computer.
- **What the AI can touch**: it can search the web; it can only read each learning project's own folder and the material folders you gave it; it can only save into the project's `files/`; it cannot run commands. To let it explain code or software elsewhere on your computer, tell Claude Code "让 Vibe Learning 能读我电脑上的文件" (let Vibe Learning read files on my computer); it will explain the risk first.
- The original upstream supports Mac; for Windows on this fork, see the top of this page. Pages and answers are in Chinese.

## Update and uninstall

- **Update**: on Windows, double-click "更新 Vibe Learning"; on Mac, say "update Vibe Learning" in Claude Code, or run the install command above again. Learning records are untouched.
- **Uninstall**: say "uninstall Vibe Learning" in Claude Code.

## Codex or other AIs

This fork already supports Codex; see [FORK.md](FORK.md). To switch to another command-line AI: the whole program calls the AI in exactly one place, `startAgent()` in `serve.mjs`. Hand this repository to your AI, have it read "换成别的 AI" (switching to another AI) in `AGENTS.md`, and change that one function accordingly.

## How it works

```
page in the browser  ⇄  serve.mjs (small local service, 127.0.0.1:4178)  ⇄  claude -p (your own Claude Code)
                              │
                  ~/.vibe-learning/<project>/: Q&A, materials
```

The page sends the question and how the page got here to the local service; the service calls Claude Code on your computer, and the answer streams back to the page, which draws as it receives. The answer format and drawing rules are in `answer-spec.md`, why the design is the way it is in `docs/design.md`; read `AGENTS.md` before changing anything.

## License

[MIT](LICENSE). The open-source libraries used by the page (marked, DOMPurify, KaTeX) and their licenses are listed in [`vendor/`](vendor/README.md).
