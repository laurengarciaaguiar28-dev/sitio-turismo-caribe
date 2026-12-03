@echo off
title Sitio Turismo Caribe - servidor
cd /d "%~dp0"
echo Iniciando el sitio... (cierra esta ventana o pulsa Ctrl+C para detenerlo)
node server.js
pause
