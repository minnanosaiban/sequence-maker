@echo off
setlocal

rem ============================================================
rem  sequence-maker deploy (GitHub Pages)
rem  Double-click after changes to update the live site.
rem  Pushing to main is the deploy: GitHub Pages rebuilds
rem  https://minnanosaiban.github.io/sequence-maker/ within ~1 minute.
rem
rem  First-time setup: none (remote origin is already
rem    https://github.com/minnanosaiban/sequence-maker.git)
rem ============================================================

echo === Deploy sequence-maker to GitHub Pages ===
cd /d "%~dp0"
echo Current: %CD%

echo === Test ===
node --test tests/*.test.js
if errorlevel 1 (
    echo [ERROR] Tests failed. Nothing was committed or pushed.
    pause
    exit /b 1
)

rem  New files are never added automatically: stop and list them, so that
rem  private notes left in this folder are not published by accident.
set "NEWFILES="
for /f "delims=" %%F in ('git ls-files --others --exclude-standard') do set "NEWFILES=1"
if defined NEWFILES goto newfiles

echo === Changes to be committed ===
git status --short
set /p CONFIRM=Commit and push these changes? [y/N]: 
if /i not "%CONFIRM%"=="y" goto cancelled

echo === Commit ^& Push to GitHub (main) ===
git add -u
git commit -m "Update sequence-maker" || echo No changes to commit
git push -u origin main
if %errorlevel% neq 0 (
    echo [ERROR] Git push failed. The live site was NOT updated.
    echo         Check your network or GitHub auth ^(gh auth status^).
    pause
    exit /b 1
)

echo === Done ===
echo Live site: https://minnanosaiban.github.io/sequence-maker/
echo (It may take about 1 minute for GitHub Pages to reflect changes.)
pause
exit /b 0

:newfiles
echo [STOP] New files found. Nothing was committed or pushed.
git ls-files --others --exclude-standard
echo.
echo To publish a file:    git add "path/to/file"   then run this again.
echo To keep it private:   move it out of this folder, or add its path to
echo                       .git\info\exclude
pause
exit /b 1

:cancelled
echo Cancelled. Nothing was committed or pushed.
pause
