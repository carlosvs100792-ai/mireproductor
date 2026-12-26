@echo off
rem Abre el programa que envia musica al iPhone por la red local.
rem Tambien puedes arrastrar tu carpeta de musica encima de este archivo.
title MiReproductor - Enviar musica
powershell -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0archivos\enviar.ps1" "%~1"
if errorlevel 1 pause
