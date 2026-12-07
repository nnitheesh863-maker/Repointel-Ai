# REPOINTEL AI — Local Development Launcher (Windows)
# Starts FastAPI (MongoDB Atlas) on :8000 and Vite React on :5173

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$PyExe = "C:\Users\nnith\AppData\Local\Python\pythoncore-3.12-64\python.exe"
$VenvSite = "$env:LOCALAPPDATA\repointel-venv-312\Lib\site-packages"

Write-Host "Starting REPOINTEL AI Backend (FastAPI + MongoDB Atlas) on http://127.0.0.1:8000 ..."
$BackendJob = Start-Job -ScriptBlock {
    param($root, $py, $site)
    Set-Location "$root\backend"
    $env:PYTHONPATH = ".;$site"
    & $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
} -ArgumentList $RepoRoot, $PyExe, $VenvSite

Write-Host "Starting REPOINTEL AI Frontend (Vite + React + Three.js) on http://localhost:5173 ..."
Set-Location "$RepoRoot\frontend"
try {
    npm run dev
} finally {
    Stop-Job $BackendJob -ErrorAction SilentlyContinue
    Remove-Job $BackendJob -ErrorAction SilentlyContinue
}
