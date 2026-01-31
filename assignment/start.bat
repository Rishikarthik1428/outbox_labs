@echo off
echo ========================================
echo Starting Email Scheduler System
echo ========================================
echo.

echo [1/4] Checking Docker containers...
docker-compose up -d
if %errorlevel% neq 0 (
    echo ERROR: Docker containers failed to start
    pause
    exit /b 1
)
echo ✓ Docker containers running
echo.

echo [2/4] Starting Backend Worker...
start "Email Scheduler - Worker" cmd /k "cd /d %~dp0backend && npm run worker"
timeout /t 3 /nobreak >nul
echo ✓ Worker started
echo.

echo [3/4] Starting Backend API Server...
start "Email Scheduler - API" cmd /k "cd /d %~dp0backend && npm run dev"
timeout /t 3 /nobreak >nul
echo ✓ API Server started
echo.

echo [4/4] Starting Frontend...
start "Email Scheduler - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
timeout /t 3 /nobreak >nul
echo ✓ Frontend started
echo.

echo ========================================
echo All services started successfully!
echo ========================================
echo.
echo Backend Worker: Running in separate window
echo Backend API:    http://localhost:4000
echo Frontend:       http://localhost:3000
echo.
echo Press any key to open the application in your browser...
pause >nul
start http://localhost:3000
