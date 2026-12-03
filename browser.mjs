// 找一个能无头跑的 Chromium（Chrome、Edge、Brave、Chromium 都行）。
// check.mjs 和 e2e.mjs 都用它：环境变量 CHROME 优先，其次按系统找常见路径。
import fs from 'node:fs';
import path from 'node:path';

const win = [
  ['PROGRAMFILES', 'Google\\Chrome\\Application\\chrome.exe'],
  ['PROGRAMFILES(X86)', 'Google\\Chrome\\Application\\chrome.exe'],
  ['LOCALAPPDATA', 'Google\\Chrome\\Application\\chrome.exe'],
  ['PROGRAMFILES(X86)', 'Microsoft\\Edge\\Application\\msedge.exe'],
  ['PROGRAMFILES', 'Microsoft\\Edge\\Application\\msedge.exe'],
  ['PROGRAMFILES', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'],
  ['PROGRAMFILES(X86)', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'],
  ['LOCALAPPDATA', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'],
].map(([env, rel]) => (process.env[env] ? path.join(process.env[env], rel) : ''));

const CANDIDATES = process.platform === 'win32' ? win : [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/brave-browser',
];

export function findChromium() {
  const fromEnv = process.env.CHROME;
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  return CANDIDATES.find((p) => p && fs.existsSync(p)) || '';
}

export const CHROMIUM_HINT = '找不到 Chrome / Edge / Brave。装一个，或者用环境变量 CHROME 指定路径。';
