@echo off
setlocal
cd /d "%~dp0"
set PORT=8787

where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%/index.html"
  py -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%/index.html"
  python -m http.server %PORT% --bind 127.0.0.1
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:%PORT%/index.html"
  npx --yes http-server . -p %PORT% -c-1
  goto :eof
)

echo.
echo Не найден Python или Node.js.
echo Открой папку в VS Code и запусти index.html через Live Server.
echo.
pause
