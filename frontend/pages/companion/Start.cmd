@echo off
setlocal
chcp 65001 >nul
title 拾金 - GPT 连接助手
set "NODE_OPTIONS="
set "NODE_PATH="
set "SHIJIN_CODEX_EXE="
set "SHIJIN_HELPER_FILE=%~dp0assistant.cjs"
if not exist "%SHIJIN_HELPER_FILE%" (
  echo 请先解压整个压缩包，再双击 Start.cmd。
  pause
  exit /b 1
)
cd /d "%SystemRoot%\System32"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $nodes=@(Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' }); $nodes+=@(Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | ForEach-Object { $_.Source }); foreach($node in $nodes) { if((Test-Path -LiteralPath $node -PathType Leaf) -and ((Get-Item -LiteralPath $node).VersionInfo.FileMajorPart -ge 22)) { & $node $env:SHIJIN_HELPER_FILE; exit $LASTEXITCODE } }; exit 22"
if errorlevel 22 echo 未找到 Node.js 22 或更高版本。请先安装新版桌面 Codex 或 Node.js LTS，再试一次。
if errorlevel 1 pause
endlocal
