@echo off
chcp 65001 >nul
title Breachpoint LAN server
cd /d "%~dp0"
set PORT=27015
set "NODE=runtime\win-x64\node.exe"
set "URL=https://nodejs.org/dist/v20.20.2/win-x64/node.exe"
if exist "%NODE%" goto run
echo.
echo  First start: downloading portable Node.js (about 70 MB) into this folder.
echo  It happens only once, nothing is installed in Windows.
echo.
if not exist "runtime\win-x64" mkdir "runtime\win-x64"
curl.exe -fL -o "%NODE%.part" "%URL%"
if errorlevel 1 powershell -NoProfile -Command "(New-Object Net.WebClient).DownloadFile('%URL%', '%CD%\%NODE%.part')"
if errorlevel 1 goto failed
move /y "%NODE%.part" "%NODE%" >nul
if exist "%NODE%" goto run
:failed
if exist "%NODE%.part" del "%NODE%.part"
echo.
echo  Download failed. Connect this computer to the internet and start this file again.
pause
exit /b 1
:run
echo.
echo  BREACHPOINT LAN SERVER  (port %PORT%)
echo  Keep this window open while others play. Ctrl+C stops the server.
echo.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/"
"%NODE%" "server\breachpoint-server.mjs" --port %PORT%
echo.
echo Server stopped.
pause
