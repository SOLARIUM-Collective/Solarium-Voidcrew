@echo off
setlocal
rem TGS 6.19.2: %1 = deployment directory, after CodeModifications are applied.
powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "%~dp0VerifyNativeLibraries.ps1" -DeploymentDirectory "%~1"
exit /b %errorlevel%
