@echo off
chcp 65001 >nul
title Breachpoint LAN server
cd /d "%~dp0"
set PORT=27015
set NODE_VERSION=v24.23.0
set ARCH=win-x64
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" set ARCH=win-arm64
set NODE=runtime\%ARCH%\node.exe
if not exist "%NODE%" (
  if not exist "runtime\%ARCH%" mkdir "runtime\%ARCH%"
  if exist "runtime\archives\node-%NODE_VERSION%-%ARCH%.zip" (
    tar -xf "runtime\archives\node-%NODE_VERSION%-%ARCH%.zip" -C "runtime\%ARCH%" --strip-components=1 "node-%NODE_VERSION%-%ARCH%/node.exe"
  ) else (
    echo Downloading portable Node.js for %ARCH% ...
    curl.exe -fL -o "%NODE%" "https://nodejs.org/dist/%NODE_VERSION%/%ARCH%/node.exe"
  )
)
if not exist "%NODE%" goto failed
echo BREACHPOINT LAN SERVER (port %PORT%). Keep this window open.
start "" cmd /c "timeout /t 2 /nobreak >nul ^& start http://localhost:%PORT%/"
"%NODE%" server\breachpoint-server.mjs --port %PORT%
echo Server stopped.
pause
exit /b 0
:failed
echo Could not prepare portable Node.js. Check the runtime archive or internet connection.
pause
exit /b 1
