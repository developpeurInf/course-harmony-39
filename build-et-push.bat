@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem La branche ouverte sur le PC est celle qui est enregistree et poussee
for /f "delims=" %%b in ('git branch --show-current') do set BRANCHE=%%b
if "%BRANCHE%"=="" (
  echo *** Aucune branche ouverte - rien n'a ete fait. ***
  pause
  exit /b 1
)
echo ============================================
echo   1/3  npm run build
echo ============================================
call npm run build
if errorlevel 1 (
  echo.
  echo *** LE BUILD A ECHOUE - rien n'a ete pousse. Copie l'erreur ci-dessus a Claude. ***
  pause
  exit /b 1
)

echo.
echo ============================================
echo   2/3  Commit sur la branche actuelle : %BRANCHE%
echo ============================================
git add -A -- . ":!build-et-push.bat"
git commit -m "Mise a jour depuis le PC"

echo.
echo ============================================
echo   3/3  git push
echo ============================================
git push -u origin %BRANCHE%
if errorlevel 1 (
  echo.
  echo *** LE PUSH A ECHOUE - verifie ta connexion GitHub. ***
  pause
  exit /b 1
)

echo.
echo Termine ! Branche poussee : %BRANCHE%
pause
