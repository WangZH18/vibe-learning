# Windows 本地安装：保留当前项目位置，不需要管理员权限，不执行远程脚本。
# 学习记录的位置：-DataDir 指定；不指定就问一次（默认不放 C 盘，有别的盘就建议别的盘）。
# 选好的位置写进程序目录的 data-home.txt，以后怎么启动都用它。
# 页面上的 AI：-Backend claude 或 -Backend codex；不写就看装了哪个（都装了用 Claude Code）。-Codex 可以写 codex 的完整路径。
param([switch]$NoOpen, [switch]$DesktopShortcut, [string]$DataDir, [switch]$Yes, [ValidateSet('claude', 'codex')][string]$Backend, [string]$Codex)
$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw '请先安装 Node.js 18 或以上版本，再重新运行 install.ps1。'
}
$nodeMajor = [int]((& node --version) -replace '^v(\d+).*', '$1')
if ($nodeMajor -lt 18) { throw '需要 Node.js 18 或以上版本。' }
$oldNoOpen = $env:VIBE_LEARNING_NO_OPEN
$oldDesktop = $env:VIBE_LEARNING_DESKTOP
$oldData = $env:VIBE_LEARNING_HOME
$oldBackend = $env:VIBE_LEARNING_BACKEND
$oldCodex = $env:VIBE_LEARNING_CODEX
try {
    $homeFile = Join-Path $PSScriptRoot 'data-home.txt'
    if ($DataDir) {
        $env:VIBE_LEARNING_HOME = [IO.Path]::GetFullPath($DataDir)
    } elseif (-not $env:VIBE_LEARNING_HOME -and -not (Test-Path -LiteralPath $homeFile)) {
        $suggest = Join-Path $PSScriptRoot 'data'
        if ($suggest -match '^[Cc]:') {
            $other = Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Name -ne 'C' -and $_.Free -gt 1GB } | Select-Object -First 1
            if ($other) { $suggest = Join-Path ($other.Name + ':\') 'VibeLearning\data' }
        }
        $answer = if ($Yes) { '' } else { Read-Host "学习记录放在哪个文件夹？直接回车用 $suggest" }
        $env:VIBE_LEARNING_HOME = [IO.Path]::GetFullPath($(if ($answer.Trim()) { $answer.Trim().Trim('"') } else { $suggest }))
    }
    if ($Backend) { $env:VIBE_LEARNING_BACKEND = $Backend }
    # Codex 在哪：-Codex 指定；不指定就用 PowerShell 自己找到的（npm 的 .ps1/.cmd 垫片、独立的 codex.exe 都算）
    if ($Codex) { $env:VIBE_LEARNING_CODEX = [IO.Path]::GetFullPath($Codex.Trim('"')) }
    elseif (-not $env:VIBE_LEARNING_CODEX) {
        $found = Get-Command codex -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found -and $found.Source) { $env:VIBE_LEARNING_CODEX = $found.Source }
    }
    if ($NoOpen) { $env:VIBE_LEARNING_NO_OPEN = '1' }
    if ($DesktopShortcut) { $env:VIBE_LEARNING_DESKTOP = [Environment]::GetFolderPath('Desktop') }
    & node (Join-Path $PSScriptRoot 'setup.mjs')
    if ($LASTEXITCODE -ne 0) { throw '安装未完成，请根据上方提示处理。' }
} finally {
    $env:VIBE_LEARNING_NO_OPEN = $oldNoOpen
    $env:VIBE_LEARNING_DESKTOP = $oldDesktop
    $env:VIBE_LEARNING_HOME = $oldData
    $env:VIBE_LEARNING_BACKEND = $oldBackend
    $env:VIBE_LEARNING_CODEX = $oldCodex
}
