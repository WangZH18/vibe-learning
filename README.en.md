> **Credits and notice: this repository is a fork of [Tasihi89/vibe-learning](https://github.com/Tasihi89/vibe-learning). Vibe Learning was created by its original author Tasihi89 and released under the MIT License; all core design and code are credited to the original author. Windows support is ported from [chimestone/vibe-learning](https://github.com/chimestone/vibe-learning). The changes added in this fork (Codex backend, choosable data folder, research-learning features for [research-lockstep](https://github.com/WangZH18/research-lockstep), and more) are listed in [FORK.md](FORK.md). To tell it apart from the original, this repository is named vibe-learning-research; the app itself is still called Vibe Learning and the command is still `$vibe-learning`.**

# Vibe Learning

[中文](README.md) | English

Write one sentence about what you want to learn. While the AI answers, it draws the idea behind it as a picture: what the pieces are, how they connect, and which rule drives them. Once you understand the picture, you can reason onward on your own. You can also hand it your own paper PDF or code folder and have it walk you through them step by step.

Runs on Windows and Mac, answering with the Claude Code or Codex on your own computer. The interface and answers are in Chinese.

![Home page: write what you want to learn](docs/images/home.png)

## Using Codex

Works with only Codex installed, no Claude Code needed. The Codex desktop app, command line or VS Code extension all work, as long as it answers normally; no extra `npm install` needed.

**1. Pick Codex at install.** Follow "Install → Windows" below and add `-Backend codex` to the install command:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Backend codex
```

The installer finds Codex by itself: first `codex` on PATH (npm and pnpm installs count), then the copy bundled with the Codex desktop app, then the one bundled with the VS Code extension. If it still can't find it, pass `-Codex <full path to codex.exe>`. If both Claude Code and Codex are installed and you don't pass `-Backend`, Claude Code is used.

**2. On Windows, set up Codex's sandbox once.** Run `codex` once in a terminal and follow the prompts. Without it, answers never arrive, and `server.log` says why.

**3. Open it with one sentence in Codex.** Installing registers it as a Codex skill (`~/.agents/skills/vibe-learning`). Start a new Codex conversation and say, for example:

```
$vibe-learning 讲讲这篇论文 D:\papers\attention.pdf
$vibe-learning 讲讲这个文件夹里的代码 D:\code\my-project
用 vibe-learning 讲讲傅里叶变换
```

(i.e. "explain this paper / the code in this folder / the Fourier transform".) Codex runs one `node ... serve.mjs --ask ...` command: it starts the service, creates a learning project and opens the learning page in the browser, which starts answering by itself. That command has to run outside the sandbox, so Codex asks you first; just approve. You can also skip Codex and double-click the "Vibe Learning" shortcut to ask on the home page.

**4. Fast / Deep.** Next to the question box on the learning page there's a switch (shown only when using Codex):

| | Effort | Web search | Good for |
| --- | --- | --- | --- |
| Fast | medium | cached pages, quicker | follow-ups, rephrasing |
| Deep | high | live pages, or whatever your `config.toml` says | hard derivations, up-to-date material |

**5. Web search.** On by default. Deep mode behaves like your normal Codex: if `web_search` in `~/.codex/config.toml` is cached / indexed / live it follows that, and if it's disabled there's no search. If your API doesn't support one kind of search and errors right away, it retries with the other kind; if neither works it answers without search and notes it in `server.log`.

**6. Fine-tuning: edit `settings.json` in the data folder** (create it if missing); no restart needed:

```json
{
  "backend": "codex",
  "fastEffort": "low",
  "deepEffort": "xhigh",
  "webSearch": true,
  "fastTier": false
}
```

- `backend`: which AI to use, `"codex"` or `"claude"`.
- `model`: which model Codex uses (any model name your Codex accepts); omit it to use your Codex default.
- `fastEffort` / `deepEffort`: reasoning effort for Fast and Deep; `effort` sets both.
- `webSearch`: `false` turns web search off.
- `fastTier`: `true` requests OpenAI's priority tier (faster, pricier); turned off automatically if your API rejects it.

To see where an answer's time goes: `server.log` has one "回答用时" (answer time) line per answer; `node bench.mjs` asks the same question in Fast and Deep through your own API and prints a table (uses quota).

**FAQ**

- **Answers never arrive**: most likely the Codex sandbox isn't set up; do step 2 once. Then check `server.log` in the data folder.
- **`codex login status` says not logged in**: that's expected when you use your own provider (`model_provider` in `config.toml`); it still works.
- **"codex not found"**: run `install.ps1 -Backend codex -Codex <full path to codex.exe>` again.
- **Codex still describes the old version after an update**: start a new Codex conversation so it reads the new skill.
- **How it differs from Claude Code**: Codex reads files by running read-only commands, and its sandbox doesn't limit where it reads, so "only the project folder" is enforced by the prompt; it can only write to the project's `files/`. See "Codex 和 Claude Code 的权限差别" in [FORK.md](FORK.md).

## What it does

- **Every answer comes with a picture the AI draws itself.** The picture uses the real names (the terms), each followed by a plain-language line. When the topic has an order to it, the picture turns page by page: each page shows one change, with the sentence explaining it drawn right next to it, like a teacher drawing on a whiteboard while talking. When the picture is tall, the "Next" button sticks to the bottom of the window, and the left/right arrow keys also turn pages.
- **Select what you didn't get and ask about it.** The follow-up hangs next to the answer as a note; a note can open into a full page where you can select and ask again.
- **Remembers how you got here.** A table of contents on the left and a map on top; important pages can be color-marked.
- **Retell**: to check whether you really understood, explain it in your own words. The AI draws what you described, compares it with the correct picture, and fixes what you got wrong. The corrected picture can be saved to "Mental models" on the home page.
- **Explains your own papers and projects** (new in this fork). Drag in a paper PDF or notes, or pick a project folder (read only). The AI first reads the material, writes a "project map" (model, algorithm, which code matches which formula), and lays out a 4 to 8 step learning route following the paper's structure; steps you have asked about or retold get checked off. Formulas are typeset like the paper, with the original page number.
- **The paper and code sit right beside you** (new in this fork). "Paper / Files / Route" in the top bar opens a side panel: read the PDF, browse the project folder, view code and notes.
- **Fast and Deep modes** (new in this fork, Codex only). Use Fast for follow-ups and Deep for hard derivations. With Claude Code every answer runs as Deep.
- **Walking away doesn't cut it off.** Go back to the home page or close the tab and the AI still finishes the answer; it shows up when you come back. Only "Stop" stops it.
- **Deleted things can be recovered.** Deleted projects and notes go to the "Trash" at the bottom of the home page, where you can restore or permanently delete them; anything in there for more than 30 days is deleted for good automatically.

![A step-by-step picture: each page shows one change, with its explanation beside it](docs/images/step.png)

![At the last page, the whole picture comes together](docs/images/answer.png)

![Learning route and formula explanation](docs/images/learning-route.png)

*Paper and code files in the side panel*

![Paper PDF side panel](docs/images/paper-sidebar.png)

![Code side panel](docs/images/code-sidebar.png)

![Fast and Deep](docs/images/fast-deep.png)

> The example content in the screenshots is a published paper.

## Install

### Windows

You need:

- Node.js 18 or later.
- Claude Code (logged in with `claude auth login`) or Codex (desktop app or command line, as long as it answers normally). With Codex, add `-Backend codex` to the install command; see "Using Codex" above.
- No WSL and no admin rights needed.

Steps:

1. On this page click the green **Code → Download ZIP**, and unzip the files into any folder you like (any name works, e.g. `D:\VibeLearning\app`).
2. In PowerShell, go into that folder and run:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
   ```

3. The installer asks once **where to keep your learning records**. By default it avoids the C drive (e.g. `D:\VibeLearning\data`); press Enter to accept. You can also pass `-DataDir D:\VibeLearning\data` directly, and `-Yes` to skip the question.
4. When it's done, the program folder has two new shortcuts: **Vibe Learning** (open) and **更新 Vibe Learning** (update). Add `-DesktopShortcut` to the install command for a desktop shortcut too.

### Mac

You need [Claude Code](https://claude.com/claude-code) installed and logged in. (This fork's changes have mainly been tested on Windows and not yet on a real Mac; issues are welcome.)

**Option 1 (recommended)**: open Claude Code and send it this:

```
帮我安装 Vibe Learning：https://github.com/WangZH18/vibe-learning-research
```

**Option 2**: open Terminal, paste this line and press Enter:

```
curl -fsSL https://raw.githubusercontent.com/WangZH18/vibe-learning-research/main/install.sh | bash
```

It takes a minute or two. The browser opens the home page by itself, and a "Vibe Learning" icon appears in Applications and on the desktop. Learning records are kept in `~/.vibe-learning/`.

### For the AI: follow this when installing for a user

- **Mac**: run `curl -fsSL https://raw.githubusercontent.com/WangZH18/vibe-learning-research/main/install.sh | bash` in the terminal. It checks that Claude Code is installed, puts the program in `~/.claude/skills/vibe-learning/` (which is also a skill), downloads a private copy of Node into `~/.vibe-learning/_node/` if Node 18+ is missing, then makes an icon, puts a shortcut on the desktop and opens the home page. No admin password needed.
- **Windows**: download this repository's ZIP (`https://github.com/WangZH18/vibe-learning-research/archive/refs/heads/main.zip`), unzip it into the folder the user picks, and run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install.ps1` inside it. Ask the user where to keep learning records first, then pass it as `-DataDir <path> -Yes`; if only Codex is installed, add `-Backend codex`.
- If something fails, follow what the error says. Usually it's the network: if GitHub or nodejs.org needs a proxy, ask the user to turn the proxy on and run it again.
- When it finishes, pass the final "装好了" (installed) paragraph to the user as is.

## How to use

- **Open**: double-click the "Vibe Learning" shortcut (on Mac, the icon in Applications or on the desktop). The service runs in the background and the browser opens the home page `http://127.0.0.1:4178/`.
- **Open it with one sentence in Codex or Claude Code**: installing registers it as a skill. Start a new conversation and say "用 vibe-learning 讲讲这篇论文" (explain this paper with vibe-learning) or "用 vibe-learning 讲讲这个文件夹" (explain this folder), or type `$vibe-learning` (`/vibe-learning` in Claude Code). It starts the service, creates a project and opens the learning page in the browser. Codex needs to run this command outside its sandbox and will ask you first; just approve (details in "Using Codex" above).
- **Learn**: write what you want to learn on the home page and press Enter. When the topic has an order, the picture is split into pages; click "Next" or use the arrow keys.
- **Explain your own project or paper**: in the home page input, click "文件夹" (folder) to pick your project folder, or "文件" (file), or just drag a paper PDF or notes in, then write what you want to understand first (leave it blank to start from the big picture).
- **Follow up**: select the part you didn't get with the mouse and click "问 AI" (ask AI).
- **Retell**: hover over an answer, click the retell icon in the top right corner, and explain it in your own words.
- **Stop the service**: run `node serve.mjs stop` in the program folder. You don't have to; it otherwise runs until shutdown.

## Update and uninstall

- **Update**: on Windows, double-click "更新 Vibe Learning" in the program folder; on Mac, run the install command above again. You can also say "更新 Vibe Learning" (update Vibe Learning) in Codex or Claude Code. The new version goes straight into the existing folder: no deleting, unzipping or renaming, and learning records, settings and shortcuts stay untouched.
  - On Windows it first downloads straight from GitHub; if that fails, it opens the download link in the browser and continues once the download finishes. If you already have the ZIP, `node update.mjs <path to ZIP>` works too; if the program folder is a git clone, use `git pull`.
- **Uninstall**: say "卸载 Vibe Learning" (uninstall Vibe Learning) in Codex or Claude Code. It stops the service and removes the program and shortcuts; it asks you first whether to delete your learning records.

## Privacy and data

- **Everything stays on your computer.** Learning records (Q&A, uploaded material, drawn pictures) are stored only in the local data folder: on Windows, the folder you chose at install (written in `data-home.txt` in the program folder); on Mac, `~/.vibe-learning/`. If the environment variable `VIBE_LEARNING_HOME` is set, it wins. The service log is `server.log` in the data folder.
- **Moving the data folder** (Windows): run `node serve.mjs stop`, move the whole old folder to the new place, then run `install.ps1` once more with the new `-DataDir`.
- **What the AI can touch**: it can search the web; it can only read each learning project's own folder and the material folders you give it (read only); it can only save into the project's `files/`; the AI in the page does not run commands. To let it explain code or software elsewhere on your computer, say "让 Vibe Learning 能读我电脑上的文件" (let Vibe Learning read files on my computer) in Codex or Claude Code (it explains the risk first). Codex's permissions differ a little from Claude Code's; see [FORK.md](FORK.md).
- **It uses your own quota.** Questions go through your own Claude Code or Codex login and quota. Each answer is thought through carefully, usually takes a minute or two, and costs more than a normal chat; with Codex you can switch to Fast mode, which is quicker and cheaper.

## Advanced settings

- The port defaults to `4178`; set the environment variable `VIBE_LEARNING_PORT` before installing to change it.
- On Windows, if Claude isn't found, set `VIBE_LEARNING_CLAUDE` to the full path of `claude.exe`; if Codex isn't found, add `-Codex <full path to codex.exe>` to the install command.
- Which AI to use, Codex's model and effort, and how to measure answer speed (`node bench.mjs`): see [FORK.md](FORK.md).
- Claude Code requests the Opus tier at high effort by default, reusing your existing model mapping and login/billing setup. If answers never come back, set `$env:VIBE_LEARNING_EFFORT = 'low'` before running the installer; the launcher remembers it. Lower effort may hurt answers to complex questions.
- Self-checks: `npm test` checks start/stop, the Q&A API and updating; `node check.mjs <learning project folder>` checks page interactions with Chrome/Edge (set `CHROME` to choose the browser); `e2e.mjs` calls the real AI and uses quota.

## Using another AI

This fork already supports Codex. To switch to another command-line AI: the whole program calls the AI in only one place, `startAgent()` in `serve.mjs`. Give this repository to your AI, have it read "换成别的 AI" (switching to another AI) in `AGENTS.md` first, and change that one function.

## How it works

```
Page in the browser  ⇄  serve.mjs (small local service, 127.0.0.1:4178)  ⇄  Claude Code or Codex (your own)
                         │
                  data folder/<project>/: Q&A, material
```

The page sends the question and this page's context to the local service, which calls Claude Code or Codex on your computer; the answer streams back and the page draws it as it arrives. The answer format and drawing rules are in `answer-spec.md`; why the design is the way it is, in `docs/design.md`; read `AGENTS.md` before changing it. What this fork changed and where it came from: [FORK.md](FORK.md).

## License

[MIT](LICENSE). The open-source libraries the page uses (marked, DOMPurify, KaTeX) and their licenses are listed in [`vendor/`](vendor/README.md).
