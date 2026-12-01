@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title VortexCut Studio - Build

echo ============================================
echo   VortexCut Studio - build para Windows
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js nao encontrado. Instale o Node.js 20+ e tente novamente.
  pause
  exit /b 1
)

if not exist node_modules (
  echo [1/5] Instalando dependencias...
  call npm install
  if errorlevel 1 goto :fail
) else (
  echo [1/5] Dependencias ja instaladas.
)

echo.
echo [2/5] Verificando sintaxe do renderer e dos efeitos...
call node scripts\check-syntax.mjs
if errorlevel 1 goto :fail

if /I "%~1"=="--skip-tests" (
  echo.
  echo [3/5] Testes pulados ^(--skip-tests^).
) else (
  echo.
  echo [3/5] Rodando testes de modulos...
  call npm test
  if errorlevel 1 goto :fail
)

echo.
echo [4/5] Empacotando aplicativo portatil...
call npx electron-builder --win portable
if errorlevel 1 (
  echo.
  echo [AVISO] electron-builder falhou. Tentando build de diretorio ^(dist\win-unpacked^)...
  call npx electron-builder --win dir
  if errorlevel 1 goto :fail
)

echo.
echo [5/5] Concluido.
echo.
if exist dist (
  echo Arquivos em: %CD%\dist
  dir /b dist
) else (
  echo Nenhum diretorio dist encontrado - verifique as mensagens acima.
)

echo.
echo Para rodar sem empacotar use: run.bat
echo Para testes completos incluindo UI: npm run test:ui
echo.
pause
exit /b 0

:fail
echo.
echo [ERRO] A compilacao falhou. Veja as mensagens acima.
pause
exit /b 1
