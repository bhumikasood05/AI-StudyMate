@echo off
cd /d "%~dp0backend"
if not exist "venv\Scripts\python.exe" (
  echo Creating virtual environment...
  python -m venv venv
  venv\Scripts\python.exe -m pip install -r requirements.txt
  echo Installing pure-Python SQLAlchemy wheel for Windows compatibility...
  if not exist "%TEMP%\studymate_wheels" mkdir "%TEMP%\studymate_wheels"
  venv\Scripts\python.exe -m pip download --no-deps --platform any --only-binary=:all: --dest "%TEMP%\studymate_wheels" "sqlalchemy>=2.0"
  venv\Scripts\python.exe -m pip install --no-deps --force-reinstall "%TEMP%\studymate_wheels\sqlalchemy-*-py3-none-any.whl"
  rmdir /s /q "%TEMP%\studymate_wheels" 2>nul
)
if not exist .env copy .env.example .env
venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
