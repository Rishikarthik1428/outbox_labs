@echo off
echo Stopping all Email Scheduler services...
echo.

echo Stopping Node.js processes...
taskkill /F /IM node.exe 2>nul
if %errorlevel% equ 0 (
    echo ✓ Node.js processes stopped
) else (
    echo ✓ No Node.js processes running
)
echo.

echo Stopping Docker containers...
docker-compose down
if %errorlevel% equ 0 (
    echo ✓ Docker containers stopped
) else (
    echo ✓ Docker containers already stopped
)
echo.

echo ========================================
echo All services stopped successfully!
echo ========================================
pause
