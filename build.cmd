@echo off
setlocal
cd /d "%~dp0"
for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VS=%%i"
if not defined VS exit /b 1
call "%VS%\VC\Auxiliary\Build\vcvars64.bat" || exit /b 1
if not exist dist mkdir dist
if not exist obj mkdir obj
python build.py || exit /b 1
nuget install Microsoft.Web.WebView2 -Version 1.0.2903.40 -ExcludeVersion -OutputDirectory obj\packages -NonInteractive -Source https://api.nuget.org/v3/index.json || exit /b 1
set "WV=obj\packages\Microsoft.Web.WebView2\build\native"
rc /nologo /fo obj\luma.res src\luma.rc || exit /b 1
cl /nologo /std:c++20 /utf-8 /EHsc /O2 /MT /DUNICODE /D_UNICODE /I"%WV%\include" src\luma.cpp /Foobj\luma.obj /Fedist\Luma-Island-0.4.0-x64.exe /link /SUBSYSTEM:WINDOWS /MANIFEST:NO obj\luma.res "%WV%\x64\WebView2LoaderStatic.lib" windowsapp.lib user32.lib ole32.lib oleaut32.lib runtimeobject.lib gdi32.lib shell32.lib shlwapi.lib version.lib advapi32.lib dxva2.lib wbemuuid.lib propsys.lib uuid.lib wlanapi.lib winhttp.lib winmm.lib crypt32.lib iphlpapi.lib ws2_32.lib bcrypt.lib || exit /b 1
python -c "from pathlib import Path; import hashlib; f=Path('dist/Luma-Island-0.4.0-x64.exe'); f.with_name('SHA256SUMS').write_text(hashlib.sha256(f.read_bytes()).hexdigest()+'  '+f.name+'\n',encoding='ascii')"
