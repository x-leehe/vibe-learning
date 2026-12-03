# Vibe Learning：给维护它的 AI 看

新开一个会话，先读这一页：产品是什么、怎么运转、改东西要守的规矩。在这个目录里开会话，Claude Code 会自动读到它（`CLAUDE.md` 引用了它），Codex 也会读。给人看的说明在 `README.md`；页面和回答为什么是现在这样，在 `docs/design.md`。

**本机如果有 `local/` 文件夹**（不进 git），里面是维护者自己的笔记，先读 `local/NOTES.md`，它补充、也优先于这一页。

学习者用中文，回复也用中文，用大白话，少用缩写和行话。

## 一分钟了解

一个在自己电脑上运行的学习小产品。学习者在首页写一句想学的，AI 回答，每个回答配一张 AI 自己画的图（SVG），帮他在脑子里搭起模型；讲的是有先后的事，这张图分几页亮出来，边讲边画：每页出一个变化，讲它的话就画在图里、挨着它（`answer-spec.md`「一步步翻」）。回答里哪段没懂，选中它接着问，问答挂在旁边的备注里，备注还能展开成整页；左边的目录、顶上的地图记着一路是怎么问下来的。想检查自己懂没懂，点白框右上角的图标开一页复述，用自己的话讲，AI 把他讲的模型画出来、和正确的对比、改正；改好的图可以收进首页的「思维模型」。

```
浏览器里的页面  ⇄  serve.mjs（本机服务，127.0.0.1:4178）  ⇄  claude -p（学习者自己的 Claude Code 登录和额度）
                         │
                  ~/.vibe-learning/<项目>/：topic.json、data/qa/<id>.json、files/
```

- **装**：`install.sh` 把这个文件夹放到 `~/.claude/skills/vibe-learning/`（它本身就是一个 Claude Code skill，`SKILL.md` 在根目录），没有合适的 Node 就下载一份放进 `~/.vibe-learning/_node/`，再运行 `setup.mjs`：做 Mac 图标、桌面放快捷方式、打开首页。再运行一次 `install.sh` 就是更新。
- **打开**：点「Vibe Learning」图标，或者 `node serve.mjs`，两者一样：服务没开就在后台开起来，再在浏览器里打开首页 `http://127.0.0.1:4178/`。服务一直开到关机。在 Claude Code 里打 `/vibe-learning` 也行（照 `SKILL.md` 打开图标）。
- **开新项目**：首页写一句话 → `POST /api/new` 建好 `<项目>/topic.json`（带 `preparing`）→ 页面跳到 `/<项目>/?ask=<原话>`，自己开始回答这句话。同时服务在后台（`prepareTopic`）照 `topic-spec.md` 让 AI 起标题、写底稿、找资料、想几个接着问的问题，写回 `topic.json`；页面发现它变了，不刷新就换上新标题。
- **提问**：`template.html` 里的 `buildPrompt()` 把材料拼成一条消息：学习者是谁、项目、资料在哪、底稿、`answer-spec.md` 全文、这一页是怎么一路长出来的、这一页最近 5 个问答、是不是在备注卡片里问的、问题本身。发到 `api/ask`，服务用 `runAgent()` 起 `claude -p`（Opus，思考力度 high）。回答是一行一个 JSON（文字块、图块），服务边收边转给页面，页面边收边画，写完存成 `data/qa/<id>.json`。
- **AI 能碰什么**：能上网查；默认只读得到这个项目的文件夹和 `sources` 里写的路径（数据目录的 `settings.json` 里 `readAnywhere: true` 时整台电脑都读得到）；只能往项目的 `files/` 里写；不能运行命令。见 `serve.mjs` 的 `CLAUDE_TOOLS`。
- **页面自己更新**：开着的页面每两秒问一次 `api/rev`。`template.html`、`home.html`、`answer-spec.md` 改了就刷新；`topic.json` 变了就重新取项目信息。

## 换成别的 AI（Codex 等）

只有 `serve.mjs` 的 `startAgent()` 在调 `claude -p`：输入是一段文字（提示词），输出要边写边交出文字（`onDelta`），查资料时报个状态（`onStatus`），最后给出全文。换成别的命令行 AI，改这一个函数，再照 `CLAUDE_TOOLS` 的意思给它同样的权限（能上网、只读项目文件夹、只写 `files/`、不能运行命令）。画图的质量要实际问几个问题看看，回答格式在 `answer-spec.md`。

## 文件

| 文件 | 用途 |
|---|---|
| `SKILL.md` | Claude Code 的 skill：打开、我想学 X、更新、能读整台电脑、出问题、卸载 |
| `install.sh` | 安装和更新（Mac）：下载到 `~/.claude/skills/vibe-learning/`、找或下载 Node、运行 `setup.mjs` |
| `setup.mjs` | 装好以后做的事：检查 Claude Code、做图标、桌面快捷方式、打开首页，最后打印给用户的几句用法 |
| `serve.mjs` | 本机服务，也是命令行：`node serve.mjs` 打开首页，`node serve.mjs <项目>` 打开某个项目，`stop` 关掉，`run` 前台运行。首页、开新项目（后台开题）、学习页、存取问答、提问都在这里 |
| `render.mjs` | 现场把 `topic.json` 和回答格式填进 `template.html`；首页的项目列表；检查一个项目的数据格式 |
| `template.html` | 学习页，所有项目共用，不为某个项目改它。AI 画的 SVG 在这里清理（去掉脚本和外部资源、给 id 加前缀）后放进页面 |
| `home.html` | 首页：开新项目、学过的项目、收进来的思维模型 |
| `answer-spec.md` | 回答格式：页面上的 AI 每次都照它答 |
| `topic-spec.md` | 开题：新项目建好后，后台的 AI 照它起标题、写底稿、想接着问的问题 |
| `schema.md` | 数据目录、`topic.json`、`data/qa/` 的格式 |
| `check.mjs` | `node check.mjs <项目目录>`：查数据格式，再用无头 Chrome 打开学习页，宽屏、中等窗口、大屏、手机各一次，把各项交互都点一遍 |
| `e2e.mjs` | `node e2e.mjs <服务地址> <一句话> <截图目录>`：用 Chrome 调试协议按真实时间走一遍「首页写一句话 → 跳进新项目 → 等回答写完」，会真的花一次回答的额度 |
| `mac/make-app.mjs` | `node mac/make-app.mjs [文件夹]`：做「Vibe Learning.app」，点它等于运行 `node serve.mjs`。应用里记着 node、这个文件夹的位置和做的时候的 PATH；每次打开从登录 shell 里取代理设置交给 claude。名字不要改：改了，用户桌面上的快捷方式会失效 |
| `mac/icon.svg`、`mac/icon.icns` | 应用的图标。改了 `icon.svg`，用无头 Chrome 截成 1024 的透明 PNG，`sips` 缩成各个尺寸，`iconutil` 生成 `icon.icns`。图里不要自带阴影，系统会加 |
| `vendor/` | 页面用的开源库（marked、DOMPurify、KaTeX），服务从 `/_vendor/` 发给页面，不从 CDN 取 |
| `docs/design.md` | 设计记录 |
| `docs/learning-science.md` | 设计背后的研究证据 |
| `docs/images/` | `README.md` 里的截图 |

服务固定在 `127.0.0.1:4178`（`VIBE_LEARNING_PORT` 可改），数据目录 `~/.vibe-learning/`（`VIBE_LEARNING_HOME` 可改），见 `schema.md`。`serve.mjs`、`render.mjs` 改过以后再运行 `node serve.mjs`，会自动重启服务；`template.html`、`home.html`、`answer-spec.md` 改了不用重启，开着的页面两秒内自己刷新。

## 改东西

- 对页面有意见，改 `template.html`；要改回答格式，改 `answer-spec.md`；改了数据结构，同时改 `schema.md`。改完对每个项目跑 `check.mjs`，有新交互就在 `check.mjs` 里加一项检查，并确认改之前的版本过不了这项检查。
- 想要的是少。加功能前先问学习者；页面上不放操作说明类的文字。`docs/design.md` 里记着试过、去掉了的东西。
- 回答格式和发给 AI 的材料里，不写要不要读文件、要不要上网查，让它自己安排。
- 改了 `serve.mjs` 或 `render.mjs`，服务又正开着（`curl --noproxy '*' 127.0.0.1:4178/__vl` 有回应、`code` 和现在的文件对不上），改完重启一次：打开「Vibe Learning」应用（`open -a "Vibe Learning"`），它发现代码变了会自己重启。页面会自己刷新，服务不会。
- 只在本地提交 git，推送前问学习者。提交说明、代码注释、文档会公开，不写学习者个人的事和他的原话。
- 定下来的设计决定，写进 `docs/design.md`，写清原因。

## 数据

- 学习者的问答和资料，不改不删，除非他要求。改数据前先看清 `data/qa/` 里有哪些文件、各是什么时候写的，他可能刚在页面上问过。
- 他对回答不满意（看不懂、太简略、太白话）：先找 `answer-spec.md` 里是哪一条让回答变成这样，改它。要重画已有的回答时，先把项目的 `data/` 和 `topic.json` 复制到数据目录下的 `_backup/<日期时间>-<项目>/`，再按新格式改写 `blocks`，问题和时间不动。
- 重画被备注引用过的回答：别的问答的 `anchor.text` 是在这个回答里选中的原文，页面靠它找位置。重画后要在新回答里挑对应的那一段，改掉 `anchor` 的 `text`、`start`、`end`，再用 `check.mjs` 确认备注还对得上。

## 测试

- 截图只看得到静态画面，滚动、溢出、图有没有画出来靠 `check.mjs`。看效果用无头 Chrome 截图：`"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --screenshot=<文件> --window-size=1500,1000 --virtual-time-budget=6000 <地址>`。
- 要测真实的提问、开题，另起一个服务，用临时的数据目录和端口（`VIBE_LEARNING_HOME=<临时目录> VIBE_LEARNING_PORT=4188 node serve.mjs run`），测完删掉，别动学习者真实的数据。关这个测试服务用 `VIBE_LEARNING_PORT=4188 node serve.mjs stop`，不要用 `pkill -f "serve.mjs run"`：学习者自己的服务也是这条命令，会被一起关掉。
- 测安装：`VIBE_LEARNING_SOURCE=<本地文件夹> VIBE_LEARNING_DIR=<临时目录>/skill VIBE_LEARNING_HOME=<临时目录>/data VIBE_LEARNING_APP_DIR=<临时目录>/apps VIBE_LEARNING_DESKTOP=<临时目录>/desktop VIBE_LEARNING_NO_OPEN=1 bash install.sh`，不碰真的「应用程序」、桌面和 skill。
- 在 Claude Code 的 Bash 里测服务时，`curl` 加 `--noproxy '*'`，不然本机请求可能被转给代理。

## Windows / dsh 移植

这个 fork 在 Windows 上跑，回答的 AI 换成 dsh（DeepSeek Harness），不再依赖 Claude Code。macOS 的老路还留着：`serve.mjs` 里 `USE_DSH = process.platform === 'win32' || process.env.VIBE_LEARNING_AGENT === 'dsh'`，为真时 `startAgent()` 一进门就把活交给 `agent-dsh.mjs`，为假时还是原来那段 `claude -p`。

| 文件 | 用途 |
|---|---|
| `agent-dsh.mjs` | 起 `dsh --profile headless --patch dsh/vibe.patch.yml --json …`，把 `text`/`tool_call`/`final` 翻成 `onDelta`/`onStatus`/结果；路径、权限、错误码都在这里 |
| `dsh/vibe.patch.yml` | 叠在 dsh-base 上的配置：打开被 headless 关掉的 `credentials`/`authorization`、选模型和 `reasoningEffort`、关掉 `tool-pwsh`/`tool-bash`、用一条 `insert` 挂上 `vl-stream.mjs` |
| `dsh/vl-stream.mjs` | dsh 插件：挂在 `agent/assistant-stream` 上，把每个 `text-delta` 写成一行 `{"type":"vl/text","text":"…"}` 交给 `agent-dsh.mjs`，页面就能边生成边画 |
| `win/install.ps1` | 安装和更新：查 node 和 dsh、robocopy 到 `%USERPROFILE%\.dsh\skills\vibe-learning`、清掉老版本的桌面图标、后台起服务（不建新图标：入口是 dsh 面板）arning」快捷方式、打开首页 |
| `dsh/panel/` | dsh 网页的客户端插件：左侧栏一个「学习」图标，点开是长得像 dsh 对话界面的学习面板，直接跟本机 4178 说话（`client.js` 是手写的浏览器 bundle，不用构建） |
| `win/launch.vbs` | 隐藏窗口起 `node serve.mjs`（自带把首页开出来），失败弹 MsgBox；安装脚本和 SKILL 指令都调它 |
| `win/make-icon.mjs`、`win/vibe-learning.ico` | 用 `mac/icon.svg` 截 256 透明 PNG 再拼成 .ico，快捷方式用它 |
| `browser.mjs` | 找 Chromium：`CHROME` → Chrome/Edge/Brave 的常见路径；`check.mjs`、`e2e.mjs` 都用它 |

dsh 这边的几个坑，改之前先知道：

- `--patch` 是启动器的参数，必须写成 `dsh --profile headless --patch <file> …`。写成 `dsh headless --patch …` 会报 `unknown option '--patch'`，写成 `dsh --patch … headless` 会报 `--profile <name> is required`。材料走 stdin（结尾是 `-`），太长，不能塞命令行。
- `dsh --json` 自己不逐字：`text` 事件在一条 assistant 消息定稿时才整块出来。所以 `dsh/vl-stream.mjs` 这个插件（由 `vibe.patch.yml` 的 `insert` 行挂上，路径相对那个 yml）订阅 `agent/assistant-stream`，把 `frame.type === 'chunk' && frame.chunk.type === 'text-delta'` 的 `frame.chunk.text` 原样写成 `{"type":"vl/text","text":…}` 行；`agent-dsh.mjs` 见到 `vl/text` 就直接喂页面（实测第一个字 2~6 秒就到），见不到（旧 dsh、插件没装上）才退回「收到整段后 300 字一块、8ms 一块」的慢放。插件在每一步开始还会发 `{"type":"vl/text","reset":true}`，页面据此清掉上一步的字。
- 逐字时 `tool_call` 不再让页面清字（`serve.mjs` 的 `onStatus(s, reset)` 把 `reset` 传下去，`agent-dsh.mjs` 在 `vl/text` 模式下传 `false`）；否则「先讲一句、再去查资料」会把刚画的话抹掉。
- 权限只有三档沙箱（`read-only` / `workspace-write` / `danger-full-access`），没有 Claude 那种按工具的白名单。所以：`research` 用 `read-only`，`learn` 用 `workspace-write`（能写整个项目文件夹，靠提示词约束「只写 files/」），都加 `--approval-policy never`（没人坐在终端前面回答问题）。
- `reasoningEffort` 只认 `off` / `low` / `high` / `max`，默认 `high` 一答要三到八分钟。实测同一个问题：`high` 505s、`low` 182s、`deepseek-flash` + `low` 158s（换小模型并不更快）、`off` 16s。默认给 `off`，图的质量够用；想让它多想就改 `low`。
- 开题（`prepareTopic`）也走同一个 `startAgent`，所以它同样按 `research` 的只读权限跑。

测试这台机器上一样跑：`node e2e.mjs http://127.0.0.1:4198 "一句话" <截图目录> 120`（本机没装 Chrome 时 `browser.mjs` 会用 Brave）；起测试服务用 `$env:VIBE_LEARNING_HOME`、`$env:VIBE_LEARNING_PORT`，测完 `node serve.mjs stop`。

### 学习界面 = 官方 chat-demo（`web/`）

2026-12 起，学习界面不再是 `template.html`，而是 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)（`cdf9617`，v0.1.4）的构建产物，放在 `web/`（生成物，别手改；来源与改动见 `web/PATCHES.md`、补丁 `dsh/chat-demo.patch`、构建配置 `dsh/vibe.rspack.config.ts`）。

- `serve.mjs` 用 `GET /app/*` 静态托管 `web/`，根路径 `/` 302 到 `/app/`（老首页挪到 `/home`）。没有 `web/` 时根路径仍回老首页。
- chat-demo 说的是 Anthropic Messages API。`serve.mjs` 的 `anthropicMessages()` 接 `POST /anthropic/v1/messages`，把 dsh 的 `--json` 事件流翻译成 SSE：先整段攒（因为 dsh 用 `onStatus(reset)` 作废前面的话，SSE 发出去收不回），跑完按 240 字切段 `content_block_delta` 发出去。
- 图文块（`{"t":"view",…}`）落到 `_chat/<会话>/fig/fig-N.svg`，回答里插一张 `![alt](/chatfig/<会话>/fig-N.svg)`；`standaloneSvg()` 往里加自带的 `<style>`（深浅两套 `:root` 变量）和 **`xmlns`**（少了它 `<img>` 里 `naturalWidth = 0`，显示破图）。
- 附件：`POST /api/upload` 收 `{name,purpose,data}` 落盘到 `_chat/_uploads/`；带附件时给 dsh 开 `learn` 工具（要 `read_image`），不带就 `none`（它一翻文件就会 reset，聊天里看起来像答一半又重来）。
- 会话 ID 走 `x-vl-session` 头（chat-demo 没发时统一用 `chat-local`）。

### dsh 网页里那个面板（`dsh/panel/`）

除了独立页面，还能在 dsh 自己的网页（默认 `http://127.0.0.1:3080`）左边栏点开一个「学习」图标。面板现在**就是一个 iframe**，装载 `/app/` 那个 chat-demo 界面（`dsh/panel/client.js` 里 `return h('div', {className:'vlp vlp-page'}, h('iframe',{src: api()+'/app/'}))`），所以会话列表、输入框、图、深浅色都跟网页版一致；进面板时用 `ctx.layout.toggleSidebar()` 把 dsh 侧栏收成图标轨道，阅读宽度全给学习界面。旧的两列界面（返回/搜索框/对话列表）留在同一个文件里当备用。

装它（只需一次）：

```powershell
dsh plugin --profile web add "C:/path/to/vibe-learning/dsh/panel"
```

（`win/install.ps1` 会顺手跑这一句；不想装面板加 `-NoPanel`，装不上也只是警告，不影响外面的学习页。）

`dsh plugin add` 会把它 link 进 `%USERPROFILE%\.dsh\profiles\web`，并因为 `package.json` 里声明了 `dsh.bundle` 而自动写进 `dsh.profile.bundles`；改完 `client.js` 不用重装，刷新 dsh 网页即可（`dsh-hmr` 会盯 `profiles/web/package.json` 和 patch）。

它是纯客户端插件，三个文件：`package.json`（`dsh.client {platform:'web'}` + `dsh.bundle.patch`）、`cordis.patch.yml`（一条 `insert`）、`client.js`（手写 bundle，`window.__ModuleLoader__.load({id, factory(require){ … }})`，只 `require('react')`）。注册两个席位：`sidebar.panellist` 放图标（`id` + `label:'学习'`），`main` 放面板（同一个 `id` 作 `key`）——dsh 里侧栏项和主面板靠同一个 id 配对，点图标会自动 `selectPanel(id)`，不用自己写点击。

几条踩过的坑：

- 面板**不能**用 `position:absolute;inset:0`：`main` 席位的外层 `<div>` 是 `display:contents`，绝对定位会按 `.frame`（整个窗口）算，面板就把左侧栏盖住了，用户回不到会话，看着像「进了一个没有出口的页面」。正确写法是 `.vlp{position:relative;flex:1 1 auto;min-width:0;min-height:0}`——父级 `.mainPanel` 是 flex，侧栏仍在左边（280px），面板只占右边那块。
- 回会话有两条路，都通：点侧栏里的任意会话（dsh 自己切回去），或面板顶栏的「← 会话」——它靠 `apply` 里 `ctx.inject(['layout'], (c) => { layoutRef = c.layout })` 拿到的 `layout.selectPanel(null)`。
- 面板问话不能只发「历史 + 问题」：回答格式（`answer-spec.md`）是页面自己拼进 prompt 的，服务端不会替你加（`ask()` 只有 `flatten(turns)`）。所以 `serve.mjs` 多开了一个 `GET /api/spec` 把 `answer-spec.md` 原文交出来，面板打开时取一次，问话时按 `buildPrompt` 的样子拼一条：主题、资料、`【回答格式】`、最近问答、这次的问题，然后只发一条 turn。
- 图是拿学习页那套颜色变量画的（`var(--accent)`、`var(--ink-2)`、`var(--sheet)` …）。面板不是学习页，不补这些变量颜色就解析不出来，色块会变成黑的——`.vlp-fig` 里照学习页深浅两套补了一份。
- `@deepseek-ai/dsh-client-ui-conversation` 这些包**不导出任何组件**（组件都在 `src/client/skeleton/*.tsx` 里，只通过 slot 注册），浏览器端能 `require` 的只有种子表里的 `react`、`react-dom`、`zod`、`@deepseek-ai/dsh-client-ui-primitives` 等。所以面板是照 dsh 的设计变量（`--dsw-alias-*`、`--dsw-specific-bubble` …）手写的，样式跟着主题走，别指望 import 原生组件。
- 跨端口取数据要 CORS：`serve.mjs` 只放行 `ALLOWED_ORIGINS`（默认含 `http://127.0.0.1:3080` 和 `http://localhost:3080`），别的站点的 `Origin` 拿不到 `Access-Control-Allow-Origin`；要加就设 `VIBE_LEARNING_ORIGINS`。
- `dsh web` 有登录 token（进程内随机生成，只打印在启动它的终端里），拿不到 token 的 headless 浏览器会被 401 挡住，所以面板只能用真浏览器验证。
