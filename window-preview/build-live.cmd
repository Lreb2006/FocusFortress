@echo off
setlocal
pushd "%~dp0"
if not exist ..\ff-live.html (
    echo Missing work\ff-live.html. Build the live frontend first. 1>&2
    exit /b 1
)
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat"
if errorlevel 1 exit /b 1
rc /nologo /fo build\live.res live.rc
if errorlevel 1 exit /b 1
cl /nologo /std:c++17 /utf-8 /O2 /MT /EHsc /W3 /DFF_LIVE /Ibuild\native\include /Fo:build\live.obj /Fe:build\Panel.exe window.cpp build\live.res build\native\x64\WebView2LoaderStatic.lib /link /subsystem:windows User32.lib Gdi32.lib Ole32.lib OleAut32.lib Shell32.lib Advapi32.lib Shlwapi.lib Version.lib
if errorlevel 1 exit /b 1
popd
