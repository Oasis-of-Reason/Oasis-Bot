@echo off
setlocal
title Virtual Oasis - Local testing
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\local.ps1" %*
if errorlevel 1 (
    pause
    exit /b 1
)
