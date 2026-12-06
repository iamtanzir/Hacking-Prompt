@echo off
rem SPDX-License-Identifier: AGPL-3.0-or-later

rem Windows entry point: double-click, or run from cmd / PowerShell.
rem   scripts\auto.cmd             every offline gate
rem   scripts\auto.cmd doctor      what this machine can run
rem   scripts\auto.cmd lab --model llama3.2
rem Open a new window-less prompt: `start "" cmd /c scripts\auto.cmd check`
node "%~dp0auto.mjs" %*
exit /b %ERRORLEVEL%
