@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Start Smart
echo.
echo   Start Smart  - preparando tudo para voce

where node >nul 2>nul || goto :tentar_local
node scripts\node-ok.js >nul 2>nul && goto :rodar

:tentar_local
if not exist ".node\node.exe" goto :baixar
".node\node.exe" scripts\node-ok.js >nul 2>nul || goto :baixar
set "PATH=%~dp0.node;%PATH%"
goto :rodar

:baixar
echo.
echo   ! Primeira vez: vou baixar o Node.js (uns 30 MB). Nao precisa de senha.
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\instalar-node.ps1"
if errorlevel 1 goto :falha
set "PATH=%~dp0.node;%PATH%"

:rodar
node iniciar.js %*
if errorlevel 1 goto :falha
echo.
echo   Start Smart desligado. Pode fechar esta janela.
goto :fim

:falha
echo.
echo   Algo deu errado. Confira sua internet e tente de novo.
echo   Se continuar, mande um print desta janela.

:fim
echo.
pause
