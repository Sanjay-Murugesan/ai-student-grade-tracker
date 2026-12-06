@echo off
REM Student Tracker - Test Suite Runner (Windows)

echo =========================================
echo Student Tracker - Test Suite Runner
echo =========================================
echo.

if not defined JAVA_HOME (
    if exist "C:\Program Files\Java\jdk-21.0.12" set "JAVA_HOME=C:\Program Files\Java\jdk-21.0.12"
) else (
    if not exist "%JAVA_HOME%\bin\java.exe" (
        if exist "C:\Program Files\Java\jdk-21.0.12" set "JAVA_HOME=C:\Program Files\Java\jdk-21.0.12"
    )
)

REM Backend Build & Tests
echo [1/2] Running Backend Build and Tests...
pushd "%~dp0backend"
call mvnw.cmd clean test
set BACKEND_RESULT=%ERRORLEVEL%
popd

if %BACKEND_RESULT% equ 0 (
    echo OK: Backend tests passed
) else (
    echo ERROR: Backend tests failed
)

REM Frontend Tests
echo.
echo [2/2] Running Frontend Tests...
pushd "%~dp0frontend\student-tracker"
set CI=true
call npm test -- --watchAll=false
set FRONTEND_RESULT=%ERRORLEVEL%
popd

if %FRONTEND_RESULT% equ 0 (
    echo OK: Frontend tests passed
) else (
    echo ERROR: Frontend tests failed
)

echo.
echo =========================================
echo Test Summary
echo =========================================

if %BACKEND_RESULT% equ 0 if %FRONTEND_RESULT% equ 0 (
    echo OK: All tests passed!
    exit /b 0
) else (
    echo ERROR: Some tests failed
    exit /b 1
)
