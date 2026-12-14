@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" || goto missing
if not exist "node_modules\opencc-js\package.json" (
 call npm.cmd ci --ignore-scripts --no-audit --no-fund || goto fail
)
set SUMIDA_OPEN=1
call npm.cmd start
if errorlevel 1 goto fail
exit /b 0
:missing
echo Install Node.js 24 or newer from https://nodejs.org/
:fail
echo See README.md for help.
pause
exit /b 1
