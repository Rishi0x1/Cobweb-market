@echo off
setlocal
cd /d "%~dp0" || exit /b 1
rem Use Git for Windows so both platforms run exactly the same updater.
set "SHELL_EXE="
for /f "delims=" %%G in ('where git.exe 2^>nul') do if exist "%%~dpG..\bin\sh.exe" set "SHELL_EXE=%%~dpG..\bin\sh.exe"
if not defined SHELL_EXE (
  echo Install Git for Windows and make git available on PATH.
  exit /b 1
)
"%SHELL_EXE%" ./start.sh "%~1"
exit /b %errorlevel%
