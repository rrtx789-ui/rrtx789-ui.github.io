@echo off
set TVR_KEEP=1
start "Thursday-VR APK" /D "%~dp0" cmd /k "build.bat apk"
