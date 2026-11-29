@echo off
rem Puts The Line back on the LG TV, for when the app has disappeared from it
rem (the Developer Mode session ran out, or Homebrew Channel was reinstalled).
rem
rem Before running: on the TV, open the Developer Mode app and check that
rem Dev Mode Status is ON. The TV must be the default webOS device, which it
rem is ("LG TV 65"); see README.md, "On an LG TV".

setlocal
cd /d "%~dp0"
set ARES=npx --yes -p @webos-tools/cli@3.2.6
set APP=io.github.skepticowl.theline

echo.
echo === Checking that the TV answers ...
call %ARES% ares-device --system-info >nul 2>&1
if not errorlevel 1 goto package

echo.
echo The TV doesn't answer, or its key has changed (it does when Developer Mode
echo or Homebrew Channel is reinstalled). To fetch the new key:
echo   1. On the TV, in the Developer Mode app, turn Key Server ON.
echo   2. Come back here and press a key; when asked, type the passphrase
echo      shown in the Developer Mode app.
pause
call %ARES% ares-novacom --getkey
if errorlevel 1 goto failed
call %ARES% ares-device --system-info >nul 2>&1
if errorlevel 1 goto failed
echo Key fetched. You can turn Key Server off again.

:package
echo.
echo === Packaging the app ...
call npm run webos
if errorlevel 1 goto failed

echo.
echo === Installing it on the TV ...
call npm run webos:install
if errorlevel 1 goto failed

echo.
echo === Starting it ...
call %ARES% ares-launch %APP%

echo.
echo Done: The Line is back on the TV. It always loads the latest version of the game.
pause
exit /b 0

:failed
echo.
echo Something went wrong (see above). Check that the TV is on, on the same
echo network, and that Dev Mode Status is ON in the Developer Mode app.
pause
exit /b 1
