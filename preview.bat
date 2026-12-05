@echo off
chcp 65001 >nul
title LUJIBAO BLOG - local preview
cd /d "%~dp0"

set PORT=8080

where py >nul 2>nul
if %errorlevel%==0 goto use_py

where python >nul 2>nul
if %errorlevel%==0 goto use_python

where npx >nul 2>nul
if %errorlevel%==0 goto use_npx

echo [!] Python / Node 都没找到。
echo     可以改用 VS Code 的 Live Server 插件打开 index.html。
pause
exit /b 1

:use_py
echo 预览地址: http://localhost:%PORT%/
echo 关闭本窗口即停止服务。
start "" "http://localhost:%PORT%/index.html"
py -m http.server %PORT%
goto end

:use_python
echo 预览地址: http://localhost:%PORT%/
echo 关闭本窗口即停止服务。
start "" "http://localhost:%PORT%/index.html"
python -m http.server %PORT%
goto end

:use_npx
echo 预览地址: http://localhost:%PORT%/
echo 关闭本窗口即停止服务。
start "" "http://localhost:%PORT%/index.html"
npx --yes serve -l %PORT% .
goto end

:end
pause