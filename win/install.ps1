# Vibe Learning：在 Windows 上安装，或者更新到最新。
#
#   pwsh -File win\install.ps1                 装到 %USERPROFILE%\.dsh\skills\vibe-learning，做快捷方式，打开首页
#   pwsh -File win\install.ps1 -NoCopy         就地用这份代码（改代码时用），只做快捷方式
#   pwsh -File win\install.ps1 -NoOpen         只装、不做打开首页这一步
#   pwsh -File win\install.ps1 -Source <目录>   从另一个目录复制（打包分发时用）
#
# 做的事：
#   1. 找一个 18 版以上的 Node
#   2. 找一个 dsh（DeepSeek Harness）：回答靠它
#   3. 把程序放到 %USERPROFILE%\.dsh\skills\vibe-learning\（它同时是 dsh 的 skill，说「用 vibe-learning」就能用）
#   4. 后台把学习服务起起来（不留控制台、不建桌面/开始菜单图标：入口是 dsh 面板和浏览器）
# 学习记录在 %USERPROFILE%\.vibe-learning\，更新时不动。
#
# 环境变量（平时不用）：VIBE_LEARNING_DIR（装到哪）、VIBE_LEARNING_HOME（数据目录）、
# VIBE_LEARNING_NO_OPEN、VIBE_LEARNING_DSH（dsh 在哪）、VIBE_LEARNING_MODEL、VIBE_LEARNING_PORT
param(
  [switch]$NoCopy,
  [switch]$NoOpen,
  [switch]$NoPanel,
  [string]$Source = ''
)

$ErrorActionPreference = 'Stop'

function Step($msg) { Write-Host "`n> $msg" -ForegroundColor Cyan }
function Fail($msg) { Write-Host "`n没装好：$msg" -ForegroundColor Red; exit 1 }

if (-not $IsWindows -and $env:OS -ne 'Windows_NT') { Fail '这个脚本只给 Windows 用。Mac 上用 install.sh。' }

# ---------- 1. Node ----------
Step '检查 Node'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Fail '找不到 Node。先从 https://nodejs.org 装一个 18 版以上的 Node，再运行一次。' }
$major = [int](& $node -p 'process.versions.node.split(".")[0]')
if ($major -lt 18) { Fail "Node 太旧（$(& $node -v)）。装一个 18 版以上的，再运行一次。" }
Write-Host "  用这个：$node（$(& $node -v)）"

# ---------- 2. dsh ----------
Step '检查 dsh'
$dsh = $env:VIBE_LEARNING_DSH
if (-not $dsh) {
  $cmd = Get-Command dsh -ErrorAction SilentlyContinue
  if ($cmd) { $dsh = $cmd.Source } else {
    $guess = Join-Path $env:USERPROFILE '.bun\bin\dsh.exe'
    if (Test-Path $guess) { $dsh = $guess }
  }
}
if ($dsh) { Write-Host "  找到了：$dsh" }
else { Write-Host '  没找到 dsh。装好 dsh 并登录一次，回答问题才能用（现在装上也能打开页面，只是问了没人答）。' -ForegroundColor Yellow }

# ---------- 3. 程序 ----------
Step '安装 Vibe Learning'
$src = if ($Source) { (Resolve-Path $Source).Path } else { Split-Path $PSScriptRoot -Parent }
$dir = if ($env:VIBE_LEARNING_DIR) { $env:VIBE_LEARNING_DIR } else { Join-Path $env:USERPROFILE '.dsh\skills\vibe-learning' }
if ($NoCopy) {
  $dir = $src
  Write-Host "  直接就地用：$dir"
} elseif ((Resolve-Path $src).Path -eq $dir -or (Test-Path (Join-Path $dir 'serve.mjs'))) {
  if ((Resolve-Path $src).Path -ne $dir) { Write-Host "  已经装过了，更新到这份代码：$dir" } else { Write-Host "  就是这里：$dir" }
  if ((Resolve-Path $src).Path -ne $dir) {
    & robocopy $src $dir /MIR /XD .git node_modules local /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { Fail "复制到 $dir 失败（robocopy 退出码 $LASTEXITCODE）。" }
  }
} else {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  & robocopy $src $dir /MIR /XD .git node_modules local /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Fail "复制到 $dir 失败（robocopy 退出码 $LASTEXITCODE）。" }
  Write-Host "  装好了：$dir"
}
$serve = Join-Path $dir 'serve.mjs'
if (-not (Test-Path $serve)) { Fail "$dir 里没有 serve.mjs，装的东西不对。" }

# ---------- 4. 起服务 ----------
# 以插件形式分发，不建桌面/开始菜单图标：入口是 dsh 网页左侧栏的「学习」，
# 以及面板右上角「在浏览器打开 ↗」。这里只把服务在后台拉起来（没有窗口）。
# 老版本会在桌面和开始菜单放图标；插件分发改用 dsh 面板当入口，这里顺手清掉
foreach ($old in @(
  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Vibe Learning.lnk'),
  (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Vibe Learning.lnk')
)) {
  if (Test-Path $old) { Remove-Item $old -Force; Write-Host "  清掉了旧图标：$old" }
}
$vbs = Join-Path $dir 'win\launch.vbs'
if (-not $NoOpen -and -not $env:VIBE_LEARNING_NO_OPEN) {
  Step '启动学习服务'
  Start-Process -FilePath (Join-Path $env:SystemRoot 'System32\wscript.exe') -ArgumentList ('"' + $vbs + '"') -WindowStyle Hidden
  $up = $false
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 400
    try { Invoke-WebRequest 'http://127.0.0.1:4178/__vl' -UseBasicParsing -TimeoutSec 2 | Out-Null; $up = $true; break } catch { }
  }
  if ($up) { Write-Host '  已经起来了：http://127.0.0.1:4178/app/' }
  else { Write-Host '  服务没起来（第一次可能要几秒）。手动起：node serve.mjs run' -ForegroundColor Yellow }
}

# ---------- 5. dsh 网页里的「学习」面板 ----------
# 装成一个 dsh 客户端插件：网页左侧栏多一个图标，点开就是学习会话，壳和 dsh 的对话界面一样。
# 装不上不算失败（比如没联网、没 pnpm），外面照样能用。
$profileDir = Join-Path $env:USERPROFILE '.dsh\profiles\web'
if (-not $NoPanel -and $dsh -and (Test-Path $profileDir)) {
  Step '装 dsh 网页里的「学习」面板'
  $panel = Join-Path $dir 'dsh\panel'
  if (Test-Path (Join-Path $panel 'package.json')) {
    try {
      & $dsh plugin --profile web add $panel 2>&1 | ForEach-Object { Write-Host "  $_" }
      if ($LASTEXITCODE -eq 0) { Write-Host '  装好了：刷新 dsh 的网页，左侧栏会多一个「学习」' }
      else { Write-Host '  没装上面板（不影响外面的学习页）。想装的话，在仓库里跑：dsh plugin --profile web add dsh\panel' -ForegroundColor Yellow }
    } catch {
      Write-Host "  没装上面板：$($_.Exception.Message)" -ForegroundColor Yellow
    }
  } else {
    Write-Host '  这份代码里没有 dsh\panel，跳过。' -ForegroundColor Yellow
  }
}

# ---------- 6. 入口 ----------
$data = if ($env:VIBE_LEARNING_HOME) { $env:VIBE_LEARNING_HOME } else { Join-Path $env:USERPROFILE '.vibe-learning' }
Write-Host ""
Write-Host "装好了（学习记录在 $data）。" -ForegroundColor Green
Write-Host "  · 打开方式一：刷新 dsh 网页，左侧栏点「学习」"
Write-Host "  · 打开方式二：面板右上角「在浏览器打开 ↗」→ http://127.0.0.1:4178/app/"
Write-Host "  · 没建桌面/开始菜单图标（插件分发，不需要）"
