@echo off
chcp 65001 >nul
title Aboelnenin Academy - Start
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto no_node

node "%~dp0start.mjs" %*
set "CODE=%errorlevel%"
if not "%CODE%"=="0" goto failed
exit /b 0

:failed
echo.
echo ============================================================
echo  تم إيقاف التشغيل مع خطأ (كود %CODE%).
echo  راجع الرسالة اللي فوق، وبعد ما تحل المشكلة دوس على الملف ده تاني.
echo ============================================================
echo.
pause
exit /b %CODE%

:no_node
echo.
echo ============================================================
echo  Node.js مش متسطّب على الجهاز.
echo  نزّله من https://nodejs.org (اختار LTS) وسطّبه،
echo  وبعدها دوس على الملف ده تاني.
echo ============================================================
echo.
pause
exit /b 1
