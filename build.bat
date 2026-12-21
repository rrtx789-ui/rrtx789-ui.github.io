@echo off
REM Thursday-VR build. Double-click = build + start for Quest VR. MAKE-APK.bat = build the APK.
if not defined TVR_KEEP (
  set "TVR_KEEP=1"
  cmd /k ""%~f0" %*"
  exit /b
)
setlocal EnableExtensions
cd /d "%~dp0"
set "CMD=%~1"
if "%CMD%"=="" set "CMD=vr"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found - downloading a portable copy into tools\ ...
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\bootstrap.ps1 -Tool node
  set "PATH=%~dp0tools\node;%PATH%"
)
where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: could not get Node.js ^(no internet?^). Install it from https://nodejs.org and run again.
  goto :end
)

if /I "%CMD%"=="verify" goto :verify
if /I "%CMD%"=="web"    goto :web
if /I "%CMD%"=="run"    goto :run
if /I "%CMD%"=="vr"     goto :vr
if /I "%CMD%"=="quest"  goto :vr
if /I "%CMD%"=="apk"    goto :apk
echo usage: build.bat [vr^|verify^|web^|run^|apk]
goto :end

:verify
node scripts\verify.mjs
goto :end

:web
node scripts\verify.mjs
if errorlevel 1 goto :end
call :makedist
goto :end

:vr
echo === Thursday-VR: build + start for Quest ===
node scripts\verify.mjs
if errorlevel 1 goto :end
call :makedist
where adb >nul 2>nul
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\bootstrap.ps1 -Tool adb
  set "PATH=%~dp0tools\platform-tools;%PATH%"
)
where adb >nul 2>nul
if errorlevel 1 (
  echo.
  echo adb unavailable. Plug in the Quest ^(Developer Mode on^), run again.
  echo Without adb you can still test on this PC at http://localhost:8080/
) else (
  adb reverse tcp:8080 tcp:8080
  echo.
  echo QUEST: open Quest Browser, go to  http://localhost:8080/   then press ENTER VR.
)
echo Server running. Close this window to stop.
node scripts\serve.mjs 8080 ..
goto :end

:run
node scripts\serve.mjs 8080 ..
goto :end

:apk
echo === Thursday-VR: building the APK in the cloud ===
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\apk-cloud.ps1
goto :end

:makedist
if exist dist rmdir /s /q dist
mkdir dist
copy /y index.html dist\ >nul
copy /y manifest.webmanifest dist\ >nul
copy /y sw.js dist\ >nul
robocopy js dist\js /E /NFL /NDL /NJH /NJS /NP >nul
robocopy vendor dist\vendor /E /NFL /NDL /NJH /NJS /NP >nul
robocopy assets dist\assets /E /NFL /NDL /NJH /NJS /NP >nul
call :bluefolder dist
powershell -NoProfile -Command "Compress-Archive -Path 'dist\*' -DestinationPath 'Thursday-VR-web.zip' -Force"
echo built dist\ ^(blue folder^) and Thursday-VR-web.zip
exit /b 0

:bluefolder
if not exist "%~1" exit /b 0
copy /y assets\blue-folder.ico "%~1\blue-folder.ico" >nul
> "%~1\desktop.ini" (
  echo [.ShellClassInfo]
  echo IconResource=blue-folder.ico,0
  echo IconFile=blue-folder.ico
  echo IconIndex=0
)
attrib +h +s "%~1\desktop.ini" >nul 2>nul
attrib +h "%~1\blue-folder.ico" >nul 2>nul
attrib +s "%~1" >nul 2>nul
exit /b 0

:end
echo.
echo (done - window stays open)
