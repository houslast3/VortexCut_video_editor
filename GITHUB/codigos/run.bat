@echo off
setlocal
cd /d "%~dp0"
title VortexCut Studio

if not exist node_modules (
  echo Instalando dependencias...
  call npm install
  if errorlevel 1 (
    echo Falha no npm install.
    pause
    exit /b 1
  )
)

echo Iniciando VortexCut Studio...
call npx electron .
if errorlevel 1 pause
