# web/ 是怎么来的

`web/` 是 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)（`cdf9617`，v0.1.4）的构建产物，
只改了四处，让它跟本机的 Vibe Learning 服务对接。这个目录是**生成物**，不要手改；
重新生成的办法见文末。

## 改了哪四处

1. `src/services/api/client.ts`
   - `export const API_ORIGIN = __API_ORIGIN__ || window.location.origin`
     —— 官方构建指向 `https://api.deepseek.com`，我们的构建在 `vibe.rspack.config.ts` 里注入空串，
     于是所有请求变成同源（`127.0.0.1:4178`），由 `serve.mjs` 接。
   - `uploadFile()` 改成 `POST ${API_ORIGIN}/api/upload`，JSON 传 `{ name, purpose, data: dataURL }`。
   - `deleteFile()` 变空实现：附件已经落在学习项目的 `_chat/<会话>/` 里，不往外删。
2. `src/components/settings/settingsDialogState.ts`
   - `ensureApiKey()` 在同源时直接返回 `true`：不弹设置、不要 Key。
3. `src/components/markdown/Link.tsx`
   - `ImageAsLink` 对 `window.location.origin + '/chatfig/'` 开头的图渲染成 `<img>`；
     别的图仍按官方的做法显示成链接（模型给的外链不可信）。
4. `src/i18n/zh.ts`、`src/i18n/en.ts`、`src/index.html`
   - `appName` / `<title>` 改成 `Vibe Learning`。

## 服务端对应的接口（`serve.mjs`）

- `GET /app/*` —— 静态文件
- `GET /models` —— 给官方那份 Key 校验用的假模型列表
- `POST /api/upload` —— 附件落盘到 `_chat/_uploads/`
- `POST /anthropic/v1/messages` —— 把 dsh 的 `--json` 事件流包成 Anthropic Messages SSE
- `GET /chatfig/<会话>/fig-N.svg` —— 回答里画的图

## 重新生成

```powershell
git clone https://github.com/deepseek-ai/chat-demo
cd chat-demo
pnpm install                 # 别挂代理，直连 registry 最快
# 把上面四处改动 patch 进去（见仓库根目录的 dsh/chat-demo.patch，有就 `git apply`）
npx rspack build --config vibe.rspack.config.ts
robocopy .\dist ..\vibe-learning\web /E
```

## 第二版（模型 / 思考 / 风格回到界面）

- 新增 `src/components/chatInput/VibeControls.tsx` + `.module.css`：输入框工具行里三个胶囊选择器 ——
  - **模型**：拉我们自己 `/api/models`（33 个，按 group 分组），非 DeepSeek 不显示「思考」；
  - **思考**：`Off / Low / High / Max`（dsh 只认这四档）；
  - **风格**：按内容来 / 讲故事 / 按部就班 / 偏爱公式。
  选完存 localStorage（`vl:model` / `vl:effort` / `vl:style`），发消息时走请求头 `x-vl-model` / `x-vl-effort` / `x-vl-style`。
- `src/services/api/client.ts`：`streamMessage()` 带上上面三个头；`uploadFile()` 打 `/api/upload`。
- `src/components/chatInput/ChatInput.tsx`：原来左边那两个「深度思考 / 智能搜索」按钮和右边重复的纸夹都删掉，换成左边的「+」，紧挨着 `VibeControls`。
- `src/components/base/icons.tsx`：加 `IconPlusOutline16`。
- `src/i18n/{zh,en}.ts`、`src/index.html`：应用名与标题改成 Vibe Learning。

服务端配合：`/api/models`、`POST /api/upload`、`POST /anthropic/v1/messages`（读三个头，调 `startDshAgent`），图从 `/chatfig/<会话>/<文件名>.svg` 出。
