@echo off
setlocal
cd /d "%~dp0"
title ELDRAS6 - Kasir & Manajemen Kos
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang.
  echo Silakan install Node.js 22 LTS dari https://nodejs.org/ lalu jalankan file ini lagi.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Menyiapkan aplikasi untuk pertama kali. Mohon tunggu...
  call npm install
  if errorlevel 1 (
    echo Instalasi gagal. Periksa koneksi internet dan coba lagi.
    pause
    exit /b 1
  )
)
start "ELDRAS6 Browser" http://localhost:3000
echo ELDRAS6 sedang berjalan. Jangan tutup jendela ini selama aplikasi digunakan.
call npm run dev
pause
