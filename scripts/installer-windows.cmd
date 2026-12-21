@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\company-installer.ps1"
if errorlevel 1 echo Installazione non completata. Leggi il messaggio precedente.
pause
