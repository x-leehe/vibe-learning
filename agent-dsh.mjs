// Vibe Learning：用这台电脑上的 dsh（DeepSeek Harness）当回答的 AI。
//
// serve.mjs 里只用两个函数：
//   const run = startDshAgent({ prompt, cwd, tools, onDelta, onStatus });
//   const r = await run.done;   // { text, model }，出问题就是 { error, message, text }
//   run.kill();                 // 学习者点了「停止」
//
// 它起一个 `dsh headless --json`，把 dsh 的事件翻译成学习页要的东西：
//   vl/text    → onDelta（插件 vl-stream.mjs 送上来的真·逐字；没有它就走下面那条）
//   text       → onDelta（一条消息定稿时的整段；按小块慢慢交，页面看上去像在写）
//   tool_call  → onStatus（去查资料了：之前说的话作废，见 serve.mjs 的 reset）
//   final      → 这一次的全文和结束原因
// dsh 自带的事件只在 assistant 消息定稿时才给文字；dsh/vl-stream.mjs 这个插件把模型中途吐的字
// 也写成 vl/text 行，两种都在这里收：来的是 vl/text 就直接喂页面，没有就退回小块慢放。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// dsh 插件（边生成边吐字），路径写成 / 分隔，塞进 YAML 里不会出转义问题
const STREAM_PLUGIN = path.join(HERE, 'dsh', 'vl-stream.mjs').replace(/\\/g, '/');

// 叠加在 dsh-base 上的配置：打开凭证、选模型、关掉 shell 工具。改模型改这个文件。
export const PATCH = process.env.VIBE_LEARNING_PATCH || path.join(HERE, 'dsh', 'vibe.patch.yml');

// 写给页面的名字（真正用哪个模型在 dsh/vibe.patch.yml 里改，这里只负责报给页面）
const MODEL = process.env.VIBE_LEARNING_MODEL || 'deepseek-v4-pro';

// 页面/面板上临时换模型或思考强度时，复制一份 patch 改几行，用完就删。
// 除了 DeepSeek，他自己在 dsh 里配的 provider（llm-pi-ai 块）也一并带上，
// 否则 headless 只认得 deepseek-official，选别的模型会报「找不到 provider」。
function patchWith(model, effort) {
  let text;
  try { text = fs.readFileSync(PATCH, 'utf8'); } catch { return { file: PATCH, temp: false }; }
  if (model) {
    text = text.replace(/^(\s*model:\s*).*$/m, (_, p) => p + model);
    const pick = listModels().find((m) => m.model === model);
    if (pick && pick.provider && !/^deepseek/i.test(pick.provider)) {
      text = text.replace(/^(\s*provider:\s*).*$/m, (_, p) => p + pick.provider);
      const pi = piAiBlock();
      if (pi && !/id:\s*llm-pi-ai/.test(text)) text = text.trimEnd() + '\n' + pi + '\n';
    }
    // 选中的模型不认思考强度（面板没给它那份下拉）时，把 reasoningEffort 删掉，免得 dsh 报错；
    // 认的（DeepSeek、他自己在 dsh 里配了 reasoningEfforts 的那几家）原样留着。
    if (!effort && !((pick && pick.effort) || /^deepseek/i.test(model))) {
      text = text.replace(/^\s*reasoningEffort:.*(\r?\n)?/m, '');
    }
  }
  if (effort && !/^\s*reasoningEffort:/m.test(text)) {
    text = text.replace(/^(\s*model:\s*.*)$/m, (_, line) => `${line}\n    reasoningEffort: ${effort}`);
  } else if (effort) {
    text = text.replace(/^(\s*reasoningEffort:\s*).*$/m, (_, p) => p + effort);
  }
  // insert 里的相对路径是按 profile 目录解析的，插件文件在仓库里，换成绝对路径才找得到
  text = text.replace(/^(\s*name:\s*)\.[\\/]vl-stream\.mjs\s*$/m, (_, p) => p + STREAM_PLUGIN);
  const file = path.join(os.tmpdir(), `vibe-learning-${process.pid}-${Date.now().toString(36)}.patch.yml`);
  try { fs.writeFileSync(file, text); } catch { return { file: PATCH, temp: false }; }
  return { file, temp: true };
}

// 用户 dsh 的家目录；他配的模型都在 profiles/<name>/cordis.patch.yml 里
function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
}

// 把 web profile 里 llm-pi-ai 那一整块原样切出来（顶层条目：行首没有空格、以 - 开头）
function piAiBlock() {
  let text;
  try { text = fs.readFileSync(path.join(dshHome(), 'profiles', 'web', 'cordis.patch.yml'), 'utf8'); } catch { return ''; }
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === '- id: llm-pi-ai');
  if (start < 0) return '';
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^-/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start, end).join('\n').trimEnd();
}

// 面板的模型下拉：两个 DeepSeek 之外，再加上他自己 dsh 里配好的 provider / model。
// 只认 llm-pi-ai 那块的形状：providers: → <键>: → displayName / models: → - id: / name:
export function listModels() {
  const out = [
    { provider: 'deepseek-official', model: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', group: 'DeepSeek', effort: true },
    { provider: 'deepseek-official', model: 'deepseek-flash', name: 'DeepSeek Flash', group: 'DeepSeek', effort: true },
  ];
  const block = piAiBlock();
  if (!block) return out;
  const lines = block.split('\n');
  let inProviders = false;
  let base = 0; // providers: 那一行的缩进，下面都按它算
  let provider = '';
  let group = '';
  let inModels = false;
  let lastIdx = -1; // 上一个 push 进来的模型，name / reasoningEfforts 都挂它身上
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const indent = raw.length - raw.replace(/^\s+/, '').length;
    const line = raw.trim();
    if (!inProviders) {
      if (/^providers:\s*$/.test(line)) { inProviders = true; base = indent; }
      continue;
    }
    const d = indent - base;
    // provider 键：比 providers: 多缩进 2，以冒号结尾、不是列表项
    if (d === 2 && /^[A-Za-z0-9._-]+:\s*$/.test(line)) {
      provider = line.slice(0, -1);
      group = provider;
      inModels = false;
      lastIdx = -1;
      continue;
    }
    if (d === 4 && /^displayName:\s*/.test(line)) {
      group = line.replace(/^displayName:\s*/, '').replace(/^["']|["']$/g, '');
      continue;
    }
    if (d === 4 && /^models:\s*$/.test(line)) { inModels = true; continue; }
    if (d <= 2) inModels = false; // 回到别的键
    if (!inModels || !provider) continue;
    if (d <= 6) lastIdx = -1;
    if (d === 6 && /^-\s*id:\s*/.test(line)) {
      const id = line.replace(/^-\s*id:\s*/, '').replace(/^["']|["']$/g, '');
      out.push({ provider, model: id, name: id, group, effort: false });
      lastIdx = out.length - 1;
      continue;
    }
    if (lastIdx < 0) continue;
    if (d === 8 && /^name:\s*/.test(line)) {
      out[lastIdx].name = line.replace(/^name:\s*/, '').replace(/^["']|["']$/g, '');
      continue;
    }
    // 模型自己声明了档位表（reasoningEfforts:），就说明它认思考强度
    if (/^reasoningEfforts:\s*$/.test(line)) out[lastIdx].effort = true;
    // input: [ text, image ] —— 能看图，粘贴的截图它才看得懂
    if (/^input:\s*\[/.test(line) && /\bimage\b/.test(line)) out[lastIdx].vision = true;
  }
  return out;
}

// 一次交给页面多少字、隔多久（页面每帧最多重画一次，小步交过去看起来像在写）
const CHUNK = 300;
const TICK = 8;

// tools：learn（回答问题：能读、能搜、能上网查，能往 files/ 里写）、research（开题：只读、只查），none。
// dsh 的权限是一整档的沙箱：read-only 什么都不能写，workspace-write 能写工作目录（就是学习项目文件夹）。
// 两种都不弹询问（--approval-policy never），没人坐在终端前面。
const MODE = { learn: 'workspace-write', research: 'read-only', none: 'read-only' };

// 系统提示：回答格式、规则都在用户消息里（answer-spec.md），这里只说身份和边界
const SYSTEM = [
  '你在一台电脑上的学习页面里当导师，学习者就坐在屏幕前，看你边讲边画。',
  '下面这条消息里有回答格式、规则和材料，严格照着做：只输出规定的那几种行，一行一个 JSON，不要用 ``` 包起来，不要加开场白。',
  '你只能上网查、读写这个学习项目自己的文件；不能运行命令，不要改 topic.json 和 data/ 里已有的内容。',
].join('\n');

// 他在 ~/.vibe-learning/settings.json 里写了 {"readAnywhere": true}，就允许它读整台电脑（见 SKILL.md）
const ROOT = process.env.VIBE_LEARNING_HOME || path.join(os.homedir(), '.vibe-learning');
function readAnywhere() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'settings.json'), 'utf8')).readAnywhere === true; } catch { return false; }
}

function systemText() {
  return readAnywhere()
    ? SYSTEM + '\n他允许你读这台电脑上任何地方的文件（只读，需要时就去读）；写还是只写这个学习项目的文件夹。'
    : SYSTEM;
}

// dsh 在哪：先看 VIBE_LEARNING_DSH，再看常见安装位置，最后交给 PATH
function dshBin() {
  const fromEnv = process.env.VIBE_LEARNING_DSH;
  if (fromEnv) return fromEnv;
  const candidates = process.platform === 'win32'
    ? [path.join(os.homedir(), '.bun', 'bin', 'dsh.exe'), path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'dsh', 'dsh.exe')]
    : ['/opt/homebrew/bin/dsh', '/usr/local/bin/dsh', path.join(os.homedir(), '.local', 'bin', 'dsh')];
  return candidates.find((p) => p && fs.existsSync(p)) ?? 'dsh';
}

// topic.json 的 sources 里写的、确实存在的文件夹：让 dsh 也能读它们（--add-dir）
function sourceDirs(cwd) {
  let topic = null;
  try { topic = JSON.parse(fs.readFileSync(path.join(cwd, 'topic.json'), 'utf8')); } catch { return []; }
  const out = new Set();
  for (const s of Array.isArray(topic?.sources) ? topic.sources : []) {
    const p = typeof s?.path === 'string' ? s.path.replace(/^~(?=\/|\\|$)/, os.homedir()) : '';
    if (!p || !path.isAbsolute(p)) continue;
    try { out.add(fs.statSync(p).isDirectory() ? p : path.dirname(p)); } catch { /* 不在了 */ }
  }
  return [...out].slice(0, 8);
}

// 查资料时说给学习者听的一句话
export function toolStatus(name, input) {
  const i = input && typeof input === 'object' ? input : {};
  const base = (f) => String(f ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';
  const cut = (v) => { const t = String(v ?? ''); return t.length > 40 ? t.slice(0, 40) + '…' : t; };
  switch (name) {
    case 'read': case 'read_image': return '在读 ' + base(i.file_path ?? i.path);
    case 'grep': return '在搜「' + cut(i.pattern) + '」';
    case 'glob': return '在找文件 ' + cut(i.pattern);
    case 'web_search': {
      const q = Array.isArray(i.queries) ? i.queries[0] : i.query ?? i.queries;
      return '在网上搜「' + cut(q) + '」';
    }
    case 'web_fetch': { try { return '在看网页 ' + new URL(i.url).host; } catch { return '在看网页'; } }
    case 'write': return '在存 ' + base(i.file_path);
    case 'edit': return '在改 ' + base(i.file_path);
    default: return '在查资料';
  }
}

// dsh 的结束原因（{kind:'completed'} 这类）和 stderr 变成页面认识的那几个错误码
function errorCode(reason, stderr) {
  const kind = typeof reason === 'string' ? reason : reason?.kind ?? '';
  if (/cancel|abort|interrupt/i.test(kind)) return 'cancelled';
  const s = String(stderr ?? '') + ' ' + kind;
  if (/MISSING_CREDENTIAL|no API key|not logged in|unauthor|401|403/i.test(s)) return 'session_expired';
  if (/ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|fetch failed|socket hang up|network/i.test(s)) return 'network';
  if (/rate.?limit|usage limit|overloaded|429|529/i.test(s)) return 'rate_limited';
  if (/context length|prompt is too long|too many tokens/i.test(s)) return 'prompt_too_large';
  return 'upstream_error';
}

export function startDshAgent({ prompt, cwd, tools, model = '', effort = '', onDelta = () => {}, onStatus = () => {}, onThinking = null }) {
  const mode = MODE[tools] ?? 'read-only';
  const patch = patchWith(model, effort);
  const used = model || MODEL;
  // --patch 是启动器的参数，要写在 --profile 后面、app 参数前面
  const args = [
    '--profile', 'headless', '--patch', patch.file,
    '--json', '--permission-mode', mode, '--approval-policy', 'never',
    ...sourceDirs(cwd).flatMap((d) => ['--add-dir', d]),
    '-', // 材料从 stdin 读：它很长，走命令行会被转义搅坏
  ];
  const child = spawn(dshBin(), args, {
    cwd,
    env: process.env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  let text = '';        // 这一次说过的全部字（查资料后作废重来）
  let live = false;
  let liveThinking = false;     // 插件在送逐字（vl/text）了：不再用小步慢放
  let timer = 0;
  let stderr = '';
  let over = false;
  let closed = false;   // dsh 说完了（final 到了），等页面把这批字收完再交结果
  let finalText = '';
  let finalReason;
  let settle;
  const done = new Promise((r) => { settle = r; });
  const queue = [];     // 还没交给页面的字

  let pumping = false;
  const finish = (o) => {
    if (over) return;
    over = true;
    queue.length = 0;
    if (timer) { clearTimeout(timer); timer = 0; }
    if (patch.temp) { try { fs.unlinkSync(patch.file); } catch { /* 已经没了 */ } }
    settle({ ...o, model: used });
  };
  // 一小块一小块交给页面；收完了才交结果（插件送逐字时不走这条路）
  const pump = () => {
    if (pumping || over || live) return;
    pumping = true;
    const step = () => {
      timer = 0;
      if (over) { pumping = false; return; }
      if (!queue.length) {
        pumping = false;
        if (closed) finish({ text: finalText || text, model: used });
        return;
      }
      const piece = queue[0];
      const s = piece.slice(0, CHUNK);
      if (s.length === piece.length) queue.shift(); else queue[0] = piece.slice(CHUNK);
      onDelta(s);
      timer = setTimeout(step, TICK);
    };
    step();
  };

  child.on('error', (e) => finish({ error: e.code === 'ENOENT' ? 'no_cli' : 'upstream_error', message: e.message, text }));
  child.stdin.on('error', () => {});
  child.stdin.end(systemText() + '\n\n' + prompt);
  child.stderr.on('data', (b) => { stderr = (stderr + b).slice(-4000); });

  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    let e;
    try { e = JSON.parse(line); } catch { return; } // 诊断行（比如模型列表）不是事件
    if (over) return;
    if (e.type === 'vl/text') {
      // 插件送上来的真·逐字：直接喂页面，停掉慢放
      if (e.reset) {
        text = '';
        queue.length = 0;
        live = false;
        if (timer) { clearTimeout(timer); timer = 0; }
        pumping = false;
        onStatus('', true);
        return;
      }
      if (typeof e.text !== 'string' || !e.text) return;
      if (!live) {
        live = true;
        queue.length = 0;
        if (timer) { clearTimeout(timer); timer = 0; }
        pumping = false;
      }
      onDelta(e.text);
    } else if (e.type === 'vl/thinking' && typeof e.text === 'string') {
      liveThinking = true;
      if (typeof onThinking === 'function') onThinking(e.text);
    } else if (e.type === 'thinking' && typeof e.text === 'string') {
      // 插件已经把思考逐段投过了，这里再来一遍就重复了；老版本 dsh 没有插件时才用这条兜底
      if (!liveThinking && typeof onThinking === 'function') onThinking(e.text);
    } else if (e.type === 'text' && typeof e.text === 'string') {
      text += e.text;
      // 有逐字就不再把整段慢放一遍（页面上已经画过了）
      if (!live) { queue.push(e.text); pump(); }
    } else if (e.type === 'tool_call') {
      // 它去查资料了：之前画的作废，等查完重说。有逐字时页面已经画了，就别清
      text = '';
      queue.length = 0;
      onStatus(toolStatus(e.tool, e.input), !live);
    } else if (e.type === 'final') {
      finalText = typeof e.text === 'string' && e.text ? e.text : text;
      finalReason = e.reason;
      closed = true;
      // 分几步走的回答：逐字流里已经含了前面几步的字，别被最后一步的定稿截短
      if (live && text && finalText && text.length > finalText.length && text.endsWith(finalText)) finalText = text;
      if (live || !queue.length) finish({ text: finalText, model: used });
      else pump();
    } else if (e.type === 'status' && e.phase === 'turn_end' && e.reason && !finalReason) {
      finalReason = e.reason;
    }
  });

  child.on('close', (code) => {
    if (over) return;
    if (closed) { finish({ text: finalText || text, model: used }); return; }
    if (stderr.trim()) console.error(new Date().toISOString(), 'dsh headless：', stderr.trim().slice(-800));
    const reason = finalReason ?? { kind: code === 0 ? 'completed' : 'error' };
    if (code === 0 && (finalText || text)) finish({ text: finalText || text, model: used });
    else finish({ error: errorCode(reason, stderr), message: stderr.trim().slice(-400), text });
  });

  return {
    done,
    kill: () => {
      if (!over) finish({ error: 'cancelled', text });
      try { child.kill(); } catch { /* 已经退出 */ }
    },
  };
}
