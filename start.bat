@echo off
setlocal
cd /d "%~dp0"

echo === LabelSense Windows Launcher ===

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Please install Node.js 22+ from https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env" (
  copy /Y ".env.example" ".env" >nul
  echo [INFO] Created .env from .env.example.
  echo [INFO] Open .env and add your GEMINI_API_KEY to enable live AI scanning and chat.
)

if not exist "node_modules" (
  echo [INFO] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [INFO] Building frontend...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
  )
)

set NODE_ENV=production
echo [INFO] Starting LabelSense Express + SQLite server on http://localhost:3000 ...
node --no-warnings=ExperimentalWarning server.ts
pause
