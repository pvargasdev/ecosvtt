@echo off
rem Gera o executavel portatil do EcosVTT em release\EcosVTT.exe.
rem Uso: de dois cliques neste arquivo (ou rode "build.bat" no terminal).
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERRO] Node.js/npm nao encontrado. Instale o Node.js e tente de novo.
    goto :fail
)

tasklist /FI "IMAGENAME eq EcosVTT.exe" 2>nul | find /I "EcosVTT.exe" >nul
if not errorlevel 1 (
    echo [ERRO] O EcosVTT esta aberto. Feche o programa e rode o build de novo.
    goto :fail
)

if not exist "node_modules" (
    echo Instalando dependencias do projeto...
    call npm ci
    if errorlevel 1 goto :fail
)

if exist "release" rmdir /s /q "release"

echo Gerando o executavel...
call npm run electron:build
if errorlevel 1 goto :fail

echo.
echo Pronto: %~dp0release\EcosVTT.exe
pause
exit /b 0

:fail
echo.
echo O build falhou.
pause
exit /b 1
