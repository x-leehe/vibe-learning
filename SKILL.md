---
name: vibe-learning
description: 打开 Vibe Learning：一个在本机网页里学东西的小程序，问一句，AI 边讲边画一张图讲给你听。用户说「/vibe-learning」「打开 Vibe Learning」「打开学习页」「我想学 X」「用 Vibe Learning 学 X」「Vibe Learning 怎么用」「更新 Vibe Learning」「让 Vibe Learning 能读我电脑上的文件」「Vibe Learning 打不开 / 报错」「卸载 Vibe Learning」时使用。
---

# Vibe Learning

这个 skill 所在的文件夹（上面写的 Base directory，一般是 `~/.dsh/skills/vibe-learning`，Windows 上是 `C:\Users\<你>\.dsh\skills\vibe-learning`）就是整个程序。学是在浏览器的网页里学，dsh 只负责打开、更新、修问题。跟用户说话用中文、用大白话，不讲技术细节，除非他问。

这是 Windows + dsh 的版本：回答由 `dsh headless` 生成（模型和思考档位写在 `$VL\dsh\vibe.patch.yml` 里），不再是 Claude Code。

下面的命令是 PowerShell（在 dsh 里就是 `pwsh` 工具）。`$VL` 指这个文件夹。

## 打开

```
wscript.exe "$VL\win\launch.vbs"
```

不弹窗、不等它结束，后台开好本机服务（`http://127.0.0.1:4178`），再在默认浏览器里打开学习界面（`/app/`，就是官方 chat-demo 那套多会话界面）。这个产品按 dsh 插件分发，不建桌面/开始菜单图标。

打开以后，用一两句话告诉他学习界面在浏览器里开好了。他是第一次用、或者问怎么用，照下面「怎么用」讲给他。

如果他用的是 dsh 自己的网页（`http://127.0.0.1:3080`），也可以不用浏览器标签：左边栏有个「学习」图标，点开就是同一个界面（面板里直接嵌着 /app/，会话列表、输入框、图都在），背后还是这个 4178 服务。第一次用得先装面板：`dsh plugin --profile web add "$VL\dsh\panel"`。

面板里想切到完整网页版（那里才有主题、语言、导入导出历史这些设置）：点面板顶部右边的「在浏览器打开 ↗」，或直接开 `http://127.0.0.1:4178/app/`。

## 我想学 X

先照「打开」把服务开起来，等这个有回应：

```
Invoke-RestMethod http://127.0.0.1:4178/__vl
```

再替他开一个项目（`<他的原话>` 照原样放进 JSON）：

```powershell
$body = @{ q = '<他的原话>' } | ConvertTo-Json -Compress
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:4178/api/new `
  -Headers @{ Origin = 'http://127.0.0.1:4178' } -ContentType 'application/json' -Body $body
```

拿到 `slug` 之后：默认界面（`/app/`）是按会话走的，最省事的路子是用 `rundll32 url.dll,FileProtocolHandler "http://127.0.0.1:4178/app/"` 把学习界面打开，跟他说在输入框里把这句话打一遍。想直接替他问也行，用老的单项目页面：`rundll32 url.dll,FileProtocolHandler "http://127.0.0.1:4178/<slug>/?ask=<他的原话，URL 编码>"`，那张页面会自己开始回答（回答格式一样）。告诉他回答在浏览器里。

## 怎么用（讲给他听）

- 左边「开启新对话」，或者直接在输入框里写一句想学的东西，按回车。AI 一边讲一边画图，图就长在回答里。
- 每个话题一个会话，左边列着历史；会话能改名、能删，回答能重新生成，也能改了自己那句话重发。
- 可以粘贴或拖一份文件、一张截图进去（图片要选能看图的模型，界面会提示）。
- 输入框上那两个开关（深度思考 / 智能搜索）是 dsh 那边的概念，学习时一般不用开。
- 用的是他自己 dsh 的额度，一答十几秒到一分钟。学习记录只存在这台电脑的 `~\.vibe-learning` 里。

## 更新

这个文件夹本身就是一份 git 仓库（origin 是他自己的 fork）：

```
git -C "$VL" pull
```

拉完不用重装，点一下图标就开新版本（`serve.mjs` / `render.mjs` / `agent-dsh.mjs` 改过，服务会自己重启）。学习记录不动。

要是它已经不是 git 仓库（当初是从别处的仓库复制装上的）：先在那个仓库里 `git pull`，再跑 `pwsh -File "$VL\win\install.ps1" -Source <仓库目录>`。

## 让它能读电脑上的文件

页面上的 AI 默认只读得到每个学习项目自己的文件夹。他想让它讲自己电脑上的代码、软件、设置时，先用一句话说清：打开以后它能读这台电脑上的所有文件；它也会上网查资料，网页里万一藏着骗 AI 的话，可能被骗去读私人文件。他同意了，在 `~\.vibe-learning\settings.json` 里写 `{"readAnywhere": true}`（文件已经有别的内容就只加这一项），下一次提问起生效。想关掉，删掉这一项。

## 出问题

- **面板点开是空的、或者首页打不开**：运行 `node "$VL\serve.mjs" run` 看它说什么；日志在 `~\.vibe-learning\server.log`。端口被占了，告诉他是哪个程序占的。
- **页面上说「找不到 dsh 命令」**：告诉他 dsh 装在哪，或者重装后在 `$VL\dsh\vibe.patch.yml` 旁边设环境变量 `VIBE_LEARNING_DSH` 指向 `dsh.exe`。
- **页面上说「没有登录」或「连不上」**：在终端跑一句 `dsh headless --json "说一句话看看"` 看能不能通。dsh 的凭证来自它自己的配置，代理要开在系统里（页面里的服务是后台进程，继承的是开机时的环境）。
- **页面上说模型找不到 / 报 patch 错**：看 `$VL\dsh\vibe.patch.yml` 里的模型名（默认 `deepseek-v4-pro`），dsh 这边认的名字可能是 `deepseek-flash`。
- **回答很慢**：把 `vibe.patch.yml` 里的 `reasoningEffort` 从 `off` 改成 `low` 会更细致但更慢；反过来改 `off` 最快。
- **用量到上限**：等额度恢复再问。

## 卸载

先 `node "$VL\serve.mjs" stop`，再 `dsh plugin --profile web remove vibe-learning`（去掉左侧栏那个入口），最后删掉 `$VL` 这个文件夹（它就在 `~\.dsh\skills\vibe-learning`）。学习记录在 `~\.vibe-learning\`，要不要删问他。

## 改它

想改页面、回答的样子，或者换成别的 AI，在 `$VL` 里开一个 dsh 会话，先读 `AGENTS.md`（Windows 上的改动集中写在里面「Windows / dsh 移植」那一节）。
