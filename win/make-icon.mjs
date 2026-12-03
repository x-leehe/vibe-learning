#!/usr/bin/env node
// 用 mac/icon.svg 做一个 Windows 图标（win/vibe-learning.ico）。
//
// 做法：拿一个 Chromium（Brave/Edge/Chrome 都行，见 browser.mjs）无头截一张 256×256 的透明 PNG，
// 再按 ICO 的格式把它包起来（Vista 以后允许图标里直接存 PNG）。
// 装好之后一般不用再跑：win/vibe-learning.ico 已经在仓库里了。改了 mac/icon.svg 才需要重跑：
//   node win/make-icon.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChromium, CHROMIUM_HINT } from '../browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);
const SIZE = 256;

const chrome = findChromium();
if (!chrome) {
  console.error(CHROMIUM_HINT);
  process.exit(1);
}

const svg = fs.readFileSync(path.join(ROOT, 'mac', 'icon.svg'), 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vl-icon-'));
const page = path.join(tmp, 'icon.html');
fs.writeFileSync(page, `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;width:${SIZE}px;height:${SIZE}px;background:transparent;overflow:hidden}
svg{display:block;width:${SIZE}px;height:${SIZE}px}</style>${svg}`);
const png = path.join(tmp, 'icon.png');
execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--hide-scrollbars', '--default-background-color=00000000',
  `--window-size=${SIZE},${SIZE}`, `--screenshot=${png}`, pathToFileURL(page).href,
], { stdio: 'ignore' });
const img = fs.readFileSync(png);
if (img.subarray(1, 4).toString() !== 'PNG') throw new Error('截图不是 PNG：' + png);

// ICO：6 字节文件头 + 16 字节目录项 + PNG 本身
const head = Buffer.alloc(22);
head.writeUInt16LE(0, 0);      // reserved
head.writeUInt16LE(1, 2);      // type: icon
head.writeUInt16LE(1, 4);      // 几张图：1
head[6] = 0;                   // 宽 256 就写 0
head[7] = 0;                   // 高 256 就写 0
head[8] = 0;                   // 调色板
head[9] = 0;                   // reserved
head.writeUInt16LE(1, 10);     // color planes
head.writeUInt16LE(32, 12);    // bits per pixel
head.writeUInt32LE(img.length, 14);
head.writeUInt32LE(22, 18);    // PNG 从第 22 字节开始

const out = path.join(HERE, 'vibe-learning.ico');
fs.writeFileSync(out, Buffer.concat([head, img]));
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`做好图标：${out}（${fs.statSync(out).size} 字节，${SIZE}×${SIZE}）`);
