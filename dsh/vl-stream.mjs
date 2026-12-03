// Vibe Learning 的 dsh 插件：把回答的字「边生成边交出来」。
//
// dsh 的 `--json` 只在一条 assistant 消息定稿时才输出整段文字，一个回答要等模型把整段写完
// （实测 10~500 秒）页面才有东西可画。但 dsh 内部本来就是一帧一帧往外推的，只是 headless
// 没有把它投出来。这个小插件挂在 `agent/assistant-stream` 上，把每个 text-delta 原样写成
// 一行 JSON 交给 agent-dsh.mjs：
//
//   {"type":"vl/text","text":"傍晚"}
//   {"type":"vl/text","reset":true}      ← 新的一个 step 开始了（重试/换消息）
//
// dsh 自带的 --json 事件照常走 stdout，agent-dsh.mjs 两种都认：有 vl/text 就实时喂页面，
// 没有（老版本 dsh、或者插件没装上）就退回「定稿后按小块慢慢喂」的老办法。
//
// 这个文件由 dsh/vibe.patch.yml 里的一条 insert 挂上去，路径相对那个 yml。
export const name = 'vibe-learning-stream';

// 只关心会话级事件：一帧都不需要工具
export const inject = ['sessions'];

export function apply(ctx) {
  ctx.on('agent/assistant-stream', (payload) => {
    const frame = payload && payload.frame;
    if (!frame) return;
    if (frame.type === 'start') {
      process.stdout.write('{"type":"vl/text","reset":true}\n');
      return;
    }
    if (frame.type !== 'chunk') return;
    const chunk = frame.chunk;
    if (!chunk || typeof chunk.text !== 'string' || !chunk.text) return;
    // 思考过程和正文分开投：页面可以把思考折起来，正文照旧一段段画
    if (chunk.type === 'reasoning-delta') {
      process.stdout.write(JSON.stringify({ type: 'vl/thinking', text: chunk.text }) + '\n');
      return;
    }
    if (chunk.type !== 'text-delta') return;
    process.stdout.write(JSON.stringify({ type: 'vl/text', text: chunk.text }) + '\n');
  }, { global: true });
}
